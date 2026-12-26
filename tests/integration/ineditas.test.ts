import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { adminClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Banca profile and inéditas: the profile reads published exams of a banca (the same query as
// src/lib/questions/profile-queries.ts); an inédita is written only by the server (service role) and then
// belongs to the shared bank once an admin approves it, found by its style banca, with the answer still hidden until
// answered.

let a: TestUser;
let b: TestUser;
let bancaId: string;
let subjectId: string;
let topicId: string | null = null;
let ineditaId: string | null = null;
const liveIds: string[] = [];
let liveStart: string | null = null;

// The live run calls generateIneditas as user b: the server client becomes b's signed-in client.
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => b.client }));
const sha = () => Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");

beforeAll(async () => {
  a = await createTestUser("ia");
  b = await createTestUser("ib");
  const banca = await a.client.rpc("ensure_banca", { banca_name: `Banca Inéditas ${Date.now()}` });
  if (banca.error) throw banca.error;
  bancaId = banca.data!;
  subjectId = (await a.client.rpc("ensure_subject", { subject_name: "Direito Administrativo" })).data!;
  const path = `${a.id}/prova-${Date.now()}.pdf`;
  const up = await a.client.storage.from("provas").upload(path, new Blob(["%PDF-1.4\n"], { type: "application/pdf" }));
  if (up.error) throw up.error;
  const exam = await a.client
    .from("prior_exams")
    .insert({ banca_id: bancaId, year: 2025, organization: "TJ", role: "Analista Judiciário", format: "true_false", booklet_path: path, booklet_sha256: sha() })
    .select("id")
    .single();
  if (exam.error) throw exam.error;
  const q = await a.client
    .from("questions")
    .insert({ origin: "original", prior_exam_id: exam.data.id, number: 1, format: "true_false", statement: "Julgue: o ato é nulo.", options: [], answer: "C", subject_id: subjectId });
  if (q.error) throw q.error;
  const pub = await a.client.from("prior_exams").update({ status: "published" }).eq("id", exam.data.id);
  if (pub.error) throw pub.error;
});

afterAll(async () => {
  const admin = adminClient();
  if (ineditaId) await admin.from("questions").delete().eq("id", ineditaId);
  if (liveIds.length) {
    const { data } = await admin.from("questions").select("subject_topic_id").in("id", liveIds);
    await admin.from("questions").delete().in("id", liveIds);
    // Assuntos the live run created (only when nothing else uses them).
    for (const id of new Set((data ?? []).flatMap((q) => (q.subject_topic_id ? [q.subject_topic_id] : [])))) {
      const used = await admin.from("questions").select("id").eq("subject_topic_id", id).limit(1);
      const linked = await admin.from("edital_topics").select("id").eq("subject_topic_id", id).limit(1);
      if (!used.data?.length && !linked.data?.length && liveStart && (await admin.from("subject_topics").select("created_at").eq("id", id).single()).data!.created_at >= liveStart) {
        await admin.from("subject_topics").delete().eq("id", id);
      }
    }
  }
  if (topicId) await admin.from("subject_topics").delete().eq("id", topicId);
  await deleteTestUser(a);
  await deleteTestUser(b);
  // The test banca has no exam left: keep the shared catalog clean.
  if (bancaId) await admin.from("bancas").delete().eq("id", bancaId);
});

describe("banca profile query", () => {
  it("reads the published questions of the banca with exam, matéria and context", async () => {
    const { data, error } = await b.client
      .from("questions")
      .select(
        `id, format, statement, options, context_id, has_figure,
         subject:subjects ( id, name ), topic:subject_topics ( id, name ),
         exam:prior_exams!inner ( id, year, role )`,
      )
      .eq("origin", "original")
      .eq("hidden", false)
      .eq("exam.banca_id", bancaId)
      .eq("exam.status", "published")
      .eq("exam.hidden", false)
      .order("created_at", { ascending: false })
      .order("id")
      .range(0, 999);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0].exam).toMatchObject({ year: 2025, role: "Analista Judiciário" });
    expect(data![0].subject?.id).toBe(subjectId);
  });
});

describe("inéditas", () => {
  it("are written by the service role with their banca and basis", async () => {
    const admin = adminClient();
    const topic = await admin.rpc("ensure_subject_topic", { target_subject: subjectId, topic_name: `Revogação teste ${Date.now()}` });
    expect(topic.error).toBeNull();
    topicId = topic.data;
    const { data, error } = await admin
      .from("questions")
      .insert({
        origin: "ai",
        owner_id: null,
        banca_id: bancaId,
        format: "true_false",
        statement: "A revogação de um ato discricionário não retroage.",
        options: [],
        answer: "C",
        status: "valid",
        subject_id: subjectId,
        subject_topic_id: topicId,
        difficulty: 2,
        explanation: "Revogação tem efeitos ex nunc.",
        ai_basis: "Tópico: Revogação. Estilo teste.",
        created_by: a.id,
      })
      .select("id")
      .single();
    expect(error).toBeNull();
    ineditaId = data!.id;
  });

  it("cannot be written by a signed-in user directly", async () => {
    const r = await b.client.from("questions").insert({ origin: "ai", format: "true_false", statement: "Forjada", options: [], answer: "C" });
    expect(r.error).not.toBeNull();
  });

  it("are shared once approved: anyone reads them, their banca and basis, but not the answer before answering", async () => {
    // Pending review, only the creator (a) sees it (decision 0014; tests/integration/inedita-review.test.ts).
    expect((await b.client.from("questions").select("id").eq("id", ineditaId!)).data).toEqual([]);
    expect((await a.client.from("questions").select("review_status").eq("id", ineditaId!).single()).data?.review_status).toBe("pending");
    const approve = await adminClient().from("questions").update({ review_status: "approved" }).eq("id", ineditaId!);
    expect(approve.error).toBeNull();
    const row = await b.client.from("questions").select("id, origin, banca_id, ai_basis").eq("id", ineditaId!).single();
    expect(row.data).toMatchObject({ origin: "ai", banca_id: bancaId, ai_basis: "Tópico: Revogação. Estilo teste." });
    expect((await b.client.from("questions").select("answer").eq("id", ineditaId!)).error).not.toBeNull();
    const found = await b.client.rpc("search_questions", { f: { banca: bancaId, origin: "ai" } });
    expect(found.data?.map((r) => r.id)).toEqual([ineditaId]);
    const update = await b.client.from("questions").update({ statement: "mudada" }).eq("id", ineditaId!).select("id");
    expect(update.data ?? []).toEqual([]);
  });
});

// Real AI calls (one heavy generation and one light check). Spends quota, so it runs only with AI_LIVE=1:
//   AI_LIVE=1 npx vitest run --config vitest.integration.config.mts tests/integration/ineditas.test.ts
describe.runIf(process.env.AI_LIVE === "1")("inéditas, live", () => {
  it("writes, checks and saves inéditas in the banca's format", { timeout: 300_000 }, async () => {
    const { generateIneditas } = await import("@/lib/questions/ineditas");
    liveStart = new Date(Date.now() - 60_000).toISOString();
    const outcome = await generateIneditas({
      userId: b.id,
      subject: { id: subjectId, name: "Direito Administrativo" },
      topic: "Revogação e anulação de atos administrativos",
      count: 2,
      format: "auto",
      banca: { id: bancaId, name: "Banca Inéditas" },
    });
    liveIds.push(...outcome.created);
    console.info("inéditas live:", JSON.stringify(outcome));
    expect(outcome.format).toBe("true_false");
    expect(outcome.smallSample).toBe(true);
    expect(outcome.created.length + outcome.discarded.similar + outcome.discarded.mismatch + outcome.discarded.invalid).toBe(2);
    if (outcome.created.length) {
      const { data } = await adminClient().from("questions").select("origin, banca_id, format, answer, ai_basis, created_by, owner_id, review_status").in("id", outcome.created);
      for (const q of data ?? []) {
        expect(q).toMatchObject({ origin: "ai", banca_id: bancaId, format: "true_false", created_by: b.id, owner_id: null, review_status: "pending" });
        expect(["C", "E"]).toContain(q.answer);
        expect(q.ai_basis).toMatch(/Estilo Banca Inéditas \(perfil de 1 questão de 1 prova, 2025\)/);
      }
    }
  });
});
