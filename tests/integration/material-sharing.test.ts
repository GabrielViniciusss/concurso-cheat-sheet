import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { adminClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Sharing a material (stage 8), through the real server code: the e-mail lookup, the share action and its neutral
// answer, the owner-only lists, the recipient's signed PDF URL (and its guard), "Fazer minha cópia" of a PDF and
// leaving the share. The server client becomes the signed-in client of whoever `as` points at.

let a: TestUser;
let b: TestUser;
let c: TestUser;
let current: TestUser;
const as = (user: TestUser) => (current = user);

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => current.client }));
vi.mock("@/lib/auth/session", () => {
  const user = async () => ({ id: current.id, email: current.email, displayName: "Teste", timezone: "America/Sao_Paulo", isAdmin: false });
  return { getCurrentUser: user, requireUser: user };
});
vi.mock("next/cache", () => ({ revalidatePath: () => {}, io: async () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));

class Redirect extends Error {
  constructor(public url: string) {
    super(`redirect ${url}`);
  }
}

async function redirectOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof Redirect) return error.url;
    throw error;
  }
  throw new Error("expected a redirect");
}

const PDF = "%PDF-1.4\n% material compartilhado\n";
let pdfId: string;
let textId: string;
let pdfPath: string;

beforeAll(async () => {
  a = await createTestUser("share-a");
  b = await createTestUser("share-b");
  c = await createTestUser("share-c");
  pdfPath = `${a.id}/${crypto.randomUUID()}.pdf`;
  const up = await a.client.storage.from("materials").upload(pdfPath, new Blob([PDF], { type: "application/pdf" }));
  if (up.error) throw up.error;
  const pdf = await a.client.from("materials").insert({ kind: "pdf", title: "Apostila", file_path: pdfPath, file_size: PDF.length }).select("id").single();
  const text = await a.client.from("materials").insert({ kind: "markdown", title: "Resumo", content: "# Resumo\n\n## Um\n\nTexto." }).select("id").single();
  if (pdf.error || text.error) throw pdf.error ?? text.error;
  pdfId = pdf.data.id;
  textId = text.data.id;
});

afterAll(async () => {
  await deleteTestUser(a);
  await deleteTestUser(b);
  await deleteTestUser(c);
});

describe("finding an account by e-mail", () => {
  it("finds only the exact address, ignoring case", async () => {
    const { findAccountIdByEmail } = await import("@/lib/materials/sharing");
    expect(await findAccountIdByEmail(b.email)).toBe(b.id);
    expect(await findAccountIdByEmail(b.email.toUpperCase())).toBe(b.id);
    expect(await findAccountIdByEmail(b.email.slice(1))).toBeNull();
    expect(await findAccountIdByEmail(`ninguem-${crypto.randomUUID()}@example.com`)).toBeNull();
  });
});

describe("sharing by e-mail", () => {
  it("answers the same whether the account exists or not, and only the owner shares", async () => {
    const { shareMaterial } = await import("@/app/(app)/materiais/actions");
    const form = (email: string) => {
      const data = new FormData();
      data.set("email", email);
      return data;
    };
    as(a);
    const found = await shareMaterial(pdfId, {}, form(b.email));
    const missing = await shareMaterial(pdfId, {}, form(`ninguem-${crypto.randomUUID()}@example.com`));
    const again = await shareMaterial(pdfId, {}, form(b.email));
    expect(found.success).toBeTruthy();
    expect(missing).toEqual(found);
    expect(again).toEqual(found);
    expect((await shareMaterial(textId, {}, form(b.email))).success).toBeTruthy();
    expect((await shareMaterial(pdfId, {}, form(a.email))).fieldErrors?.email).toBeTruthy();
    expect((await shareMaterial(pdfId, {}, form("não é e-mail"))).fieldErrors?.email).toBeTruthy();

    as(b);
    expect((await shareMaterial(pdfId, {}, form(c.email))).error).toBeTruthy();
    const shares = await adminClient().from("material_shares").select("recipient_id").eq("material_id", pdfId);
    expect(shares.data?.map((s) => s.recipient_id)).toEqual([b.id]);
  });

  it("lists shares by display name for the owner only", async () => {
    const { listShares } = await import("@/lib/materials/sharing");
    as(a);
    const shares = await listShares(pdfId);
    expect(shares.map((s) => s.name)).toEqual(["Teste SHARE-B"]);
    expect(JSON.stringify(shares)).not.toContain("@");
    as(b);
    expect(await listShares(pdfId)).toEqual([]);
  });
});

describe("what the recipient sees", () => {
  it("keeps 'mine' lists owner-only and lists shared materials apart", async () => {
    const { listMaterials, getMaterial, getOwnMaterial } = await import("@/lib/materials/queries");
    const { listSharedWithMe } = await import("@/lib/materials/sharing");
    as(b);
    expect(await listMaterials()).toEqual([]);
    const shared = await listSharedWithMe();
    expect(new Set(shared.map((m) => m.id))).toEqual(new Set([pdfId, textId]));
    expect(shared.every((m) => m.sharedBy === "Teste SHARE-A")).toBe(true);
    expect((await listSharedWithMe({ kind: "pdf" })).map((m) => m.id)).toEqual([pdfId]);

    const material = await getMaterial(textId);
    expect(material?.isOwner).toBe(false);
    expect(material?.content).toContain("Texto.");
    expect(await getOwnMaterial(textId)).toBeNull();
    as(c);
    expect(await getMaterial(textId)).toBeNull();
  });

  it("signs the PDF for the recipient, never for a file outside the owner's folder", async () => {
    const { getMaterial, materialPdfUrl } = await import("@/lib/materials/queries");
    as(b);
    const own = await b.client.storage.from("materials").createSignedUrl(pdfPath, 60);
    expect(own.data).toBeNull();
    const material = await getMaterial(pdfId);
    const url = await materialPdfUrl(material!);
    expect(url).toBeTruthy();
    expect(await (await fetch(url!)).text()).toBe(PDF);
    expect(await materialPdfUrl({ ...material!, owner_id: b.id })).toBeNull();
  });

  it("makes the recipient's own copy of a PDF, in their folder", async () => {
    const { copyMaterial } = await import("@/app/(app)/materiais/actions");
    as(b);
    const url = await redirectOf(() => copyMaterial(pdfId, null));
    const copyId = /\/materiais\/([0-9a-f-]{36})\?aviso=copia-criada/.exec(url)?.[1];
    expect(copyId).toBeTruthy();
    const copy = await b.client.from("materials").select("owner_id, file_path, source_material_id, title").eq("id", copyId!).single();
    expect(copy.data?.owner_id).toBe(b.id);
    expect(copy.data?.source_material_id).toBe(pdfId);
    expect(copy.data?.file_path?.startsWith(`${b.id}/`)).toBe(true);
    const file = await b.client.storage.from("materials").download(copy.data!.file_path!);
    expect(await file.data?.text()).toBe(PDF);

    as(c);
    expect(await redirectOf(() => copyMaterial(pdfId, null))).toBe("/materiais");
  });

  it("refuses changes and links from the recipient", async () => {
    const { deleteMaterial, saveLinks } = await import("@/app/(app)/materiais/actions");
    as(b);
    expect(await redirectOf(() => deleteMaterial(textId))).toBe("/materiais");
    expect((await saveLinks(textId, {}, new FormData())).error).toBeTruthy();
    expect((await adminClient().from("materials").select("id").eq("id", textId)).data).toHaveLength(1);
  });

  it("leaves the share and loses access; the owner can stop sharing too", async () => {
    const { leaveShare, unshareMaterial } = await import("@/app/(app)/materiais/actions");
    const { getMaterial } = await import("@/lib/materials/queries");
    as(b);
    expect(await redirectOf(() => leaveShare(textId))).toContain("/materiais");
    expect(await getMaterial(textId)).toBeNull();

    as(a);
    const share = await a.client.from("material_shares").select("id").eq("material_id", pdfId).single();
    await unshareMaterial(pdfId, share.data!.id);
    as(b);
    expect(await getMaterial(pdfId)).toBeNull();
  });
});
