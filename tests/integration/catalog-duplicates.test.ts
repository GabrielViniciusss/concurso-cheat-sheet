import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { adminClient, anonClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Private copies of a catalog concurso (decision 0013), against the real database: the "same concurso" key, the
// owner's catalog_matches(), the admin overview (nothing for anyone else), and the /admin/concursos actions run as a
// plain account and as an admin (publish, notice to the owner of the copy, once).

const state: { client: SupabaseClient<Database> | null } = { client: null };
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => state.client }));
const { notifyCatalogDuplicate, publishPrivateExam } = await import("@/app/(app)/admin/concursos/actions");

const admin = adminClient();
const tag = randomUUID().slice(0, 8);
const SHA = randomUUID().replaceAll("-", "").repeat(2);
let owner: TestUser;
let other: TestUser;
let boss: TestUser;
let catalogId: string;
let copyId: string;
let toPublishId: string;
let requestId: string;
let sourceBefore: { last_run_at: string | null; last_ok_at: string | null; last_error: string | null; item_count: number } | null = null;

async function privateExam(user: TestUser, { edital_sha256, ...fields }: { title: string; organization?: string; edital_sha256?: string }) {
  const exam = await user.client.from("exams").insert(fields).select("id").single();
  if (exam.error) throw exam.error;
  // Only the server writes the hash (from the PDF's bytes): set it as the service role.
  if (edital_sha256) {
    const hashed = await adminClient().from("exams").update({ edital_sha256 }).eq("id", exam.data.id);
    if (hashed.error) throw hashed.error;
  }
  const role = await user.client.from("exam_roles").insert({ exam_id: exam.data.id, name: "Analista" }).select("id").single();
  if (role.error) throw role.error;
  const mine = await user.client.from("user_exams").insert({ exam_id: exam.data.id, role_id: role.data.id });
  if (mine.error) throw mine.error;
  return exam.data.id;
}

beforeAll(async () => {
  [owner, other, boss] = await Promise.all([createTestUser("dup-owner"), createTestUser("dup-other"), createTestUser("dup-admin")]);
  const promoted = await admin.from("profiles").update({ role: "admin" }).eq("id", boss.id);
  if (promoted.error) throw promoted.error;
  const source = await admin.from("radar_sources").select("last_run_at, last_ok_at, last_error, item_count").eq("source", "catalog").single();
  if (source.error) throw source.error;
  sourceBefore = source.data;

  const catalog = await admin
    .from("exams")
    .insert({ title: `Tribunal de Justiça Teste ${tag}`, organization: "Órgão  de Teste", is_public: true })
    .select("id")
    .single();
  if (catalog.error) throw catalog.error;
  catalogId = catalog.data.id;
  // Same concurso typed differently: case, accents and spaces.
  copyId = await privateExam(owner, { title: `  TRIBUNAL DE JUSTICA   teste ${tag}`, organization: "orgao de teste" });
  toPublishId = await privateExam(owner, { title: `Outro concurso ${tag}`, edital_sha256: SHA });
  const request = await owner.client.from("exam_publication_requests").insert({ exam_id: toPublishId, note: "Conferido." }).select("id").single();
  if (request.error) throw request.error;
  requestId = request.data.id;
});

afterAll(async () => {
  for (const id of [catalogId, toPublishId]) if (id) await admin.from("exams").delete().eq("id", id);
  if (sourceBefore) await admin.from("radar_sources").update(sourceBefore).eq("source", "catalog");
  await Promise.all([deleteTestUser(owner), deleteTestUser(other), deleteTestUser(boss)]);
});

describe("exam_match_key", () => {
  it("ignores case, accents and extra spaces", async () => {
    const one = await other.client.rpc("exam_match_key", { p_title: " Concurso  da   PARAÍBA ", p_organization: "Tribunal de Justiça" });
    const two = await other.client.rpc("exam_match_key", { p_title: "concurso da paraiba", p_organization: "TRIBUNAL DE JUSTICA" });
    expect(one.error).toBeNull();
    expect(one.data).toBe("concurso da paraiba|tribunal de justica");
    expect(two.data).toBe(one.data);
  });

  it("is not open without a session", async () => {
    const anon = await anonClient().rpc("exam_match_key", { p_title: "a", p_organization: "b" });
    expect(anon.error).not.toBeNull();
  });
});

describe("catalog_matches", () => {
  it("shows the owner the catalog concurso a private copy looks like", async () => {
    const { data, error } = await owner.client.rpc("catalog_matches", { p_exam: copyId });
    expect(error).toBeNull();
    expect(data).toEqual([{ id: catalogId, title: `Tribunal de Justiça Teste ${tag}`, organization: "Órgão  de Teste", same_edital: false }]);
  });

  it("lets only the owner dismiss the header line of their copy", async () => {
    const mine = await owner.client.from("user_exams").select("id").eq("exam_id", copyId).single();
    const dismissed = await owner.client.from("user_exams").update({ catalog_hint_dismissed: catalogId }).eq("id", mine.data!.id).select("catalog_hint_dismissed");
    expect(dismissed.data).toEqual([{ catalog_hint_dismissed: catalogId }]);
    const meddled = await other.client.from("user_exams").update({ catalog_hint_dismissed: null }).eq("id", mine.data!.id).select("id");
    expect(meddled.data ?? []).toEqual([]);
    await owner.client.from("user_exams").update({ catalog_hint_dismissed: null }).eq("id", mine.data!.id);
  });

  it("matches by the same edital file even with another title", async () => {
    const twin = await privateExam(other, { title: `Nome diferente ${tag}`, edital_sha256: SHA });
    // toPublishId (same file) is still private: no catalog match yet.
    expect((await other.client.rpc("catalog_matches", { p_exam: twin })).data).toEqual([]);
    await admin.from("exams").delete().eq("id", twin);
  });

  it("tells nothing about someone else's private concurso", async () => {
    const { data } = await other.client.rpc("catalog_matches", { p_exam: copyId });
    expect(data ?? []).toEqual([]);
  });
});

describe("admin_private_exams", () => {
  it("returns nothing to a plain account", async () => {
    const { data, error } = await other.client.rpc("admin_private_exams");
    expect(error).toBeNull();
    expect(data).toEqual([]);
    expect((await anonClient().rpc("admin_private_exams")).error).not.toBeNull();
  });

  it("lists private concursos for an admin, with members, request and catalog match", async () => {
    const { data, error } = await boss.client.rpc("admin_private_exams");
    expect(error).toBeNull();
    const copy = data?.find((row) => row.id === copyId);
    expect(copy).toMatchObject({ created_by: owner.id, roles: 1, members: 1, catalog_id: catalogId, catalog_same_edital: false, notified_at: null });
    const asked = data?.find((row) => row.id === toPublishId);
    expect(asked).toMatchObject({ pending_request_id: requestId, catalog_id: null, edital_sha256: SHA });
    expect(data?.some((row) => row.id === catalogId)).toBe(false);
  });
});

describe("/admin/concursos actions", () => {
  it("refuses a plain account (even the owner)", async () => {
    for (const user of [other, owner]) {
      state.client = user.client;
      expect((await publishPrivateExam(toPublishId)).error).toBeTruthy();
      expect((await notifyCatalogDuplicate(copyId, catalogId)).error).toBeTruthy();
    }
    const exam = await admin.from("exams").select("is_public").eq("id", toPublishId).single();
    expect(exam.data?.is_public).toBe(false);
    const notices = await owner.client.from("notifications").select("id").eq("kind", "catalog_duplicate");
    expect(notices.data).toHaveLength(0);
  });

  it("lets an admin tell the owner of the copy, once", async () => {
    state.client = boss.client;
    const sent = await notifyCatalogDuplicate(copyId, catalogId);
    expect(sent.success).toBe("Aviso enviado para quem cadastrou.");
    const again = await notifyCatalogDuplicate(copyId, catalogId);
    expect(again.success).toMatch(/^Já avisado/);

    const notices = await owner.client.from("notifications").select("kind, href, dedupe_key").eq("kind", "catalog_duplicate");
    expect(notices.data).toEqual([{ kind: "catalog_duplicate", href: `/radar/entrar/${catalogId}`, dedupe_key: `catalog_duplicate:${copyId}:${catalogId}` }]);
    const listed = await boss.client.rpc("admin_private_exams");
    expect(listed.data?.find((row) => row.id === copyId)?.notified_at).toBeTruthy();
    // Nothing moved or deleted: the copy is still private and still the owner's.
    const copy = await owner.client.from("exams").select("is_public").eq("id", copyId).single();
    expect(copy.data?.is_public).toBe(false);
  });

  it("does not send the notice for a concurso that does not match", async () => {
    state.client = boss.client;
    const wrong = await notifyCatalogDuplicate(toPublishId, catalogId);
    expect(wrong.error).toBeTruthy();
  });

  it("lets an admin publish, approving the pending request", async () => {
    state.client = boss.client;
    const published = await publishPrivateExam(toPublishId);
    expect(published.success).toMatch(/^Concurso publicado no catálogo/);
    const exam = await admin.from("exams").select("is_public").eq("id", toPublishId).single();
    expect(exam.data?.is_public).toBe(true);
    const request = await admin.from("exam_publication_requests").select("status, decided_at").eq("id", requestId).single();
    expect(request.data?.status).toBe("approved");
    expect(request.data?.decided_at).toBeTruthy();
    const decision = await owner.client.from("notifications").select("kind").eq("kind", "catalog_decision");
    expect(decision.data).toHaveLength(1);
    expect((await publishPrivateExam(toPublishId)).error).toBe("Este concurso já está no catálogo.");
  });

  it("then finds other private copies of the same edital file", async () => {
    const twin = await privateExam(other, { title: `Nome diferente ${tag}`, edital_sha256: SHA });
    const { data } = await other.client.rpc("catalog_matches", { p_exam: twin });
    expect(data).toEqual([expect.objectContaining({ id: toPublishId, same_edital: true })]);
    await admin.from("exams").delete().eq("id", twin);
  });
});
