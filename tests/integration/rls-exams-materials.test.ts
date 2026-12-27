import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

let a: TestUser;
let b: TestUser;
let examId: string;
let roleId: string;
let topicId: string;
let userExamId: string;
let materialId: string;

const pdf = new Blob(["%PDF-1.4\n%test\n"], { type: "application/pdf" });

beforeAll(async () => {
  a = await createTestUser("a");
  b = await createTestUser("b");

  const exam = await a.client.from("exams").insert({ title: "Concurso de teste" }).select("id").single();
  if (exam.error) throw exam.error;
  examId = exam.data.id;

  const role = await a.client.from("exam_roles").insert({ exam_id: examId, name: "Analista" }).select("id").single();
  if (role.error) throw role.error;
  roleId = role.data.id;

  const topic = await a.client
    .from("edital_topics")
    .insert({ role_id: roleId, discipline: "Banco de dados", text: "SQL" })
    .select("id")
    .single();
  if (topic.error) throw topic.error;
  topicId = topic.data.id;

  const userExam = await a.client.from("user_exams").insert({ exam_id: examId, role_id: roleId }).select("id").single();
  if (userExam.error) throw userExam.error;
  userExamId = userExam.data.id;

  const material = await a.client
    .from("materials")
    .insert({ kind: "markdown", title: "SQL", content: "# SQL\n\nSELECT" })
    .select("id")
    .single();
  if (material.error) throw material.error;
  materialId = material.data.id;
});

afterAll(async () => {
  await deleteTestUser(a);
  await deleteTestUser(b);
});

describe("catalog concursos typed in by hand", () => {
  it("are visible only to their creator while private", async () => {
    const own = await a.client.from("exams").select("id").eq("id", examId);
    expect(own.data).toHaveLength(1);
    const other = await b.client.from("exams").select("id").eq("id", examId);
    expect(other.data).toEqual([]);
    const roles = await b.client.from("exam_roles").select("id").eq("exam_id", examId);
    expect(roles.data).toEqual([]);
    const topics = await b.client.from("edital_topics").select("id").eq("role_id", roleId);
    expect(topics.data).toEqual([]);
    const anon = await anonClient().from("exams").select("id");
    expect(anon.data ?? []).toEqual([]);
  });

  it("cannot be created as public by a user", async () => {
    const { error } = await a.client.from("exams").insert({ title: "Público?", is_public: true } as never);
    expect(error).not.toBeNull();
  });

  it("only point at an edital in the creator's own folder", async () => {
    // The editais bucket lets whoever sees a concurso read its edital: a row pointing at someone else's file would
    // expose that file.
    const foreign = `${a.id}/alheio.pdf`;
    const created = await b.client.from("exams").insert({ title: "Intruso", edital_path: foreign }).select("id");
    expect(created.error?.code).toBe("42501");
    const own = await b.client.from("exams").insert({ title: "Meu", edital_path: `${b.id}/meu.pdf` }).select("id").single();
    expect(own.error).toBeNull();
    const moved = await b.client.from("exams").update({ edital_path: foreign }).eq("id", own.data!.id).select("id");
    expect(moved.error?.code).toBe("42501");
    // The service role (and admins) stay free.
    expect((await adminClient().from("exams").update({ edital_path: foreign }).eq("id", own.data!.id)).error).toBeNull();
    await adminClient().from("exams").delete().eq("id", own.data!.id);
  });

  it("leave the edital hash and version to the server", async () => {
    // The hash says which PDF the edital is (duplicates, the catalog offer): a copy could claim a real edital's.
    const sha = "a".repeat(64);
    const forged = await a.client.from("exams").insert({ title: "Cópia", edital_sha256: sha }).select("id");
    expect(forged.error?.code).toBe("42501");
    const rehash = await a.client.from("exams").update({ edital_sha256: sha }).eq("id", examId).select("id");
    expect(rehash.error?.code).toBe("42501");
    const bump = await a.client.from("exams").update({ edital_version: 5 }).eq("id", examId).select("id");
    expect(bump.error?.code).toBe("42501");

    // A new PDF through the API drops the old file's hash; the server stores the new one.
    expect((await adminClient().from("exams").update({ edital_sha256: sha }).eq("id", examId)).error).toBeNull();
    const swapped = await a.client.from("exams").update({ edital_path: `${a.id}/outro.pdf` }).eq("id", examId);
    expect(swapped.error).toBeNull();
    const after = await adminClient().from("exams").select("edital_sha256, edital_version").eq("id", examId).single();
    expect(after.data).toEqual({ edital_sha256: null, edital_version: 1 });
    await a.client.from("exams").update({ edital_path: null }).eq("id", examId);
  });

  it("cannot be edited or joined by another user", async () => {
    await b.client.from("exams").update({ title: "Invadido" }).eq("id", examId);
    const { data } = await adminClient().from("exams").select("title").eq("id", examId).single();
    expect(data?.title).toBe("Concurso de teste");

    const join = await b.client.from("user_exams").insert({ exam_id: examId, role_id: roleId });
    expect(join.error).not.toBeNull();

    const topic = await b.client.from("edital_topics").insert({ role_id: roleId, discipline: "X", text: "Y" });
    expect(topic.error).not.toBeNull();
  });

  it("become read-only for everyone but admins once public", async () => {
    await adminClient().from("exams").update({ is_public: true }).eq("id", examId);
    try {
      const seen = await b.client.from("exams").select("id").eq("id", examId);
      expect(seen.data).toHaveLength(1);
      const topics = await b.client.from("edital_topics").select("id").eq("role_id", roleId);
      expect(topics.data).toHaveLength(1);

      await a.client.from("exams").update({ title: "Mudado pelo criador" }).eq("id", examId);
      const { data } = await adminClient().from("exams").select("title").eq("id", examId).single();
      expect(data?.title).toBe("Concurso de teste");

      const otherJoin = await b.client.from("user_exams").insert({ exam_id: examId, role_id: roleId }).select("id").single();
      expect(otherJoin.error).toBeNull();
      // b's own "meu concurso" is invisible to a
      const fromA = await a.client.from("user_exams").select("id").eq("id", otherJoin.data!.id);
      expect(fromA.data).toEqual([]);
      await b.client.from("user_exams").delete().eq("id", otherJoin.data!.id);
    } finally {
      await adminClient().from("exams").update({ is_public: false }).eq("id", examId);
    }
  });

  it("reuse bancas by name, ignoring case", async () => {
    const name = `Banca Teste ${randomUUID().slice(0, 6)}`;
    const first = await a.client.rpc("ensure_banca", { banca_name: name });
    const second = await b.client.rpc("ensure_banca", { banca_name: `  ${name.toUpperCase()} ` });
    expect(first.error).toBeNull();
    expect(second.data).toBe(first.data);
    await adminClient().from("bancas").delete().eq("id", first.data!);
  });
});

describe("materials", () => {
  it("are private to the owner", async () => {
    const other = await b.client.from("materials").select("id").eq("id", materialId);
    expect(other.data).toEqual([]);
    await b.client.from("materials").update({ title: "Invadido" }).eq("id", materialId);
    const { data } = await adminClient().from("materials").select("title").eq("id", materialId).single();
    expect(data?.title).toBe("SQL");
  });

  it("start with version 1 and append a version on every save", async () => {
    const saved = await a.client.rpc("save_material_version", { p_material_id: materialId, p_content: "# SQL\n\nJOIN" });
    expect(saved.error).toBeNull();
    expect(saved.data).toBe(2);

    const versions = await a.client
      .from("material_versions")
      .select("version, content, author_kind")
      .eq("material_id", materialId)
      .order("version");
    expect(versions.data).toEqual([
      { version: 1, content: "# SQL\n\nSELECT", author_kind: "user" },
      { version: 2, content: "# SQL\n\nJOIN", author_kind: "user" },
    ]);

    const otherVersions = await b.client.from("material_versions").select("id").eq("material_id", materialId);
    expect(otherVersions.data).toEqual([]);
    const otherSave = await b.client.rpc("save_material_version", { p_material_id: materialId, p_content: "x" });
    expect(otherSave.error).not.toBeNull();
  });

  it("keep history immutable", async () => {
    await a.client.from("material_versions").delete().eq("material_id", materialId);
    const { data } = await adminClient().from("material_versions").select("id").eq("material_id", materialId);
    expect(data?.length).toBeGreaterThanOrEqual(2);
  });

  it("link only to the owner's concursos and to readable topics", async () => {
    const link = await a.client.from("user_exam_materials").insert({ user_exam_id: userExamId, material_id: materialId });
    expect(link.error).toBeNull();
    const topic = await a.client.from("material_topics").insert({ material_id: materialId, topic_id: topicId, sections: "1, 3-5" });
    expect(topic.error).toBeNull();

    const bMaterial = await b.client.from("materials").insert({ kind: "note", title: "Nota", content: "x" }).select("id").single();
    const steal = await b.client.from("user_exam_materials").insert({ user_exam_id: userExamId, material_id: bMaterial.data!.id });
    expect(steal.error).not.toBeNull();
    const privateTopic = await b.client.from("material_topics").insert({ material_id: bMaterial.data!.id, topic_id: topicId });
    expect(privateTopic.error).not.toBeNull();

    const seen = await b.client.from("material_topics").select("topic_id").eq("material_id", materialId);
    expect(seen.data).toEqual([]);
  });

  it("refuse a PDF path outside the owner's folder", async () => {
    const { error } = await a.client
      .from("materials")
      .insert({ kind: "pdf", title: "PDF alheio", file_path: `${b.id}/arquivo.pdf` });
    expect(error).not.toBeNull();
  });
});

describe("storage", () => {
  it("keeps material PDFs inside the owner's folder", async () => {
    const path = `${a.id}/${randomUUID()}.pdf`;
    const upload = await a.client.storage.from("materials").upload(path, pdf);
    expect(upload.error).toBeNull();

    const intrude = await b.client.storage.from("materials").upload(`${a.id}/${randomUUID()}.pdf`, pdf);
    expect(intrude.error).not.toBeNull();

    const download = await b.client.storage.from("materials").download(path);
    expect(download.error).not.toBeNull();
    const list = await b.client.storage.from("materials").list(a.id);
    expect(list.data ?? []).toEqual([]);

    const own = await a.client.storage.from("materials").download(path);
    expect(own.error).toBeNull();
  });

  it("rejects files that are not PDF", async () => {
    const { error } = await a.client.storage
      .from("materials")
      .upload(`${a.id}/${randomUUID()}.txt`, new Blob(["oi"], { type: "text/plain" }));
    expect(error).not.toBeNull();
  });

  it("shares an edital file only through a concurso the reader can see", async () => {
    const path = `${a.id}/${randomUUID()}.pdf`;
    expect((await a.client.storage.from("editais").upload(path, pdf)).error).toBeNull();
    await a.client.from("exams").update({ edital_path: path }).eq("id", examId);

    expect((await b.client.storage.from("editais").download(path)).error).not.toBeNull();

    await adminClient().from("exams").update({ is_public: true }).eq("id", examId);
    try {
      expect((await b.client.storage.from("editais").download(path)).error).toBeNull();
    } finally {
      await adminClient().from("exams").update({ is_public: false }).eq("id", examId);
    }
  });
});

describe("orphan upload cleanup", () => {
  it("lists only unreferenced files and only to the service role", async () => {
    const orphan = `${a.id}/${randomUUID()}.pdf`;
    const used = `${a.id}/${randomUUID()}.pdf`;
    await a.client.storage.from("materials").upload(orphan, pdf);
    await a.client.storage.from("materials").upload(used, pdf);
    await a.client.from("materials").insert({ kind: "pdf", title: "Usado", file_path: used });

    const listed = await adminClient().rpc("orphan_uploads", { min_age: "0 seconds", max_rows: 1000 });
    expect(listed.error).toBeNull();
    const names = (listed.data ?? []).map((row) => row.name);
    expect(names).toContain(orphan);
    expect(names).not.toContain(used);

    const young = await adminClient().rpc("orphan_uploads", { min_age: "24 hours", max_rows: 1000 });
    expect((young.data ?? []).map((row) => row.name)).not.toContain(orphan);

    const asUser = await a.client.rpc("orphan_uploads", { min_age: "0 seconds", max_rows: 10 });
    expect(asUser.error).not.toBeNull();
  });
});
