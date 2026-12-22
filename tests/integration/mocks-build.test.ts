import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Json } from "@/lib/supabase/database.types";
import { adminClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Building simulados (src/lib/mocks/create.ts) with the person's own client: only valid, visible questions they can
// read, of the block's format and matérias, never repeated; rules and time scaled; prior exams and answer sheets.

let a: TestUser;
let b: TestUser;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => b.client }));

const { createBankMock, createPriorMock, createSheetMock } = await import("@/lib/mocks/create");

const tag = randomUUID().slice(0, 6);
const subjectA = `Matéria Simulado A ${tag}`;
const subjectB = `Matéria Simulado B ${tag}`;
const subjectIds: string[] = [];
let bancaId: string;
let examTf: string;
const allowed = new Map<string, string>(); // question id → subject
const forbidden = new Set<string>();
let answeredId: string;
const sha = () => Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");

async function priorExam(user: TestUser, format: "true_false" | "multiple_choice", questions: { subject: string; status?: "valid" | "annulled"; hidden?: boolean }[], publish = true) {
  const path = `${user.id}/prova-${randomUUID()}.pdf`;
  const up = await user.client.storage.from("provas").upload(path, new Blob(["%PDF-1.4\n"], { type: "application/pdf" }));
  if (up.error) throw up.error;
  const exam = await user.client
    .from("prior_exams")
    .insert({ banca_id: bancaId, year: 2025, organization: "Órgão", role: "Cargo", format, booklet_path: path, booklet_sha256: sha() })
    .select("id")
    .single();
  if (exam.error) throw exam.error;
  const ids: string[] = [];
  for (const [i, q] of questions.entries()) {
    const row = await user.client
      .from("questions")
      .insert({
        origin: "original",
        prior_exam_id: exam.data.id,
        number: i + 1,
        format,
        statement: `Questão ${i + 1}`,
        options: format === "multiple_choice" ? [{ letter: "A", text: "a" }, { letter: "B", text: "b" }] : [],
        answer: format === "true_false" ? "C" : "A",
        status: q.status ?? "valid",
        subject_id: q.subject,
      })
      .select("id")
      .single();
    if (row.error) throw row.error;
    ids.push(row.data.id);
  }
  if (publish) {
    const pub = await user.client.from("prior_exams").update({ status: "published" }).eq("id", exam.data.id);
    if (pub.error) throw pub.error;
  }
  for (const [i, q] of questions.entries()) if (q.hidden) await adminClient().from("questions").update({ hidden: true }).eq("id", ids[i]);
  return { id: exam.data.id, ids };
}

async function concurso(user: TestUser, rules: NonNullable<Json>, disciplines: string[], banca: string | null) {
  const exam = await user.client.from("exams").insert({ title: `Concurso ${tag}`, banca_id: banca }).select("id").single();
  if (exam.error) throw exam.error;
  const role = await user.client.from("exam_roles").insert({ exam_id: exam.data.id, name: "Cargo", rules }).select("id").single();
  if (role.error) throw role.error;
  for (const [i, discipline] of disciplines.entries()) {
    const topic = await user.client.from("edital_topics").insert({ role_id: role.data.id, discipline, text: `Tópico ${i}`, position: i });
    if (topic.error) throw topic.error;
  }
  const mine = await user.client.from("user_exams").insert({ exam_id: exam.data.id, role_id: role.data.id }).select("id").single();
  if (mine.error) throw mine.error;
  return mine.data.id;
}

const RULES = {
  blocks: [
    { name: "Bloco A", questions: 3, weight: 1, format: "true_false", penalty: 1, minScore: 2 },
    { name: "Bloco B", questions: 2, weight: 2, format: "true_false", penalty: 1, minScore: null },
  ],
  minTotal: 4,
  durationMinutes: 50,
};

let userExam: string;
let bareUserExam: string;

beforeAll(async () => {
  a = await createTestUser("mockb-a");
  b = await createTestUser("mockb-b");
  bancaId = (await a.client.rpc("ensure_banca", { banca_name: `Banca Simulado ${tag}` })).data!;
  for (const name of [subjectA, subjectB]) subjectIds.push((await a.client.rpc("ensure_subject", { subject_name: name })).data!);
  const [sa, sb] = subjectIds;

  const tf = await priorExam(a, "true_false", [
    { subject: sa },
    { subject: sa },
    { subject: sa },
    { subject: sa },
    { subject: sa, status: "annulled" },
    { subject: sa, hidden: true },
    { subject: sb },
    { subject: sb },
  ]);
  examTf = tf.id;
  tf.ids.slice(0, 4).forEach((id) => allowed.set(id, sa));
  tf.ids.slice(6).forEach((id) => allowed.set(id, sb));
  forbidden.add(tf.ids[4]).add(tf.ids[5]);

  const mc = await priorExam(a, "multiple_choice", [{ subject: sa }, { subject: sa }]);
  mc.ids.forEach((id) => forbidden.add(id));
  const review = await priorExam(a, "true_false", [{ subject: sa }], false);
  review.ids.forEach((id) => forbidden.add(id));
  const foreign = await a.client
    .from("questions")
    .insert({ origin: "manual", owner_id: a.id, format: "true_false", statement: "Minha", options: [], answer: "C", subject_id: sa })
    .select("id")
    .single();
  forbidden.add(foreign.data!.id);

  userExam = await concurso(b, RULES, [subjectA, subjectB], bancaId);
  bareUserExam = await concurso(b, {}, [subjectA, subjectB], null);

  answeredId = tf.ids[0];
  const answer = await b.client.from("question_answers").insert({ question_id: answeredId, choice: "C" });
  if (answer.error) throw answer.error;
});

afterAll(async () => {
  await deleteTestUser(b);
  await deleteTestUser(a);
  const admin = adminClient();
  if (bancaId) await admin.from("bancas").delete().eq("id", bancaId);
  if (subjectIds.length) await admin.from("subjects").delete().in("id", subjectIds);
});

async function itemsOf(mockId: string) {
  const { data, error } = await b.client.from("mock_exam_items").select("position, block, question_id").eq("mock_exam_id", mockId).order("position");
  if (error) throw error;
  return data;
}

describe("createBankMock", () => {
  it("builds the full exam from readable, valid questions of each block's matérias, never repeated", async () => {
    const result = await createBankMock(b.id, userExam, { disciplines: [[subjectA], [subjectB]] });
    if ("error" in result) throw new Error(result.error);
    expect(result.shortages).toEqual([]);
    const items = await itemsOf(result.id);
    expect(items.map((i) => i.position)).toEqual([1, 2, 3, 4, 5]);
    expect(items.map((i) => i.block)).toEqual([0, 0, 0, 1, 1]);
    const ids = items.map((i) => i.question_id!);
    expect(new Set(ids).size).toBe(5);
    for (const id of ids) expect(forbidden.has(id)).toBe(false);
    expect(ids.slice(0, 3).every((id) => allowed.get(id) === subjectIds[0])).toBe(true);
    expect(ids.slice(3).every((id) => allowed.get(id) === subjectIds[1])).toBe(true);
    // Three unanswered questions of A exist: the answered one waits.
    expect(ids).not.toContain(answeredId);

    const { data: mock } = await b.client.from("mock_exams").select("kind, title, duration_minutes, rules").eq("id", result.id).single();
    expect(mock).toMatchObject({ kind: "bank", title: "Simulado completo", duration_minutes: 50 });
    expect(mock!.rules).toEqual({
      blocks: [
        { name: "Bloco A", weight: 1, penalty: 1, minScore: 2, format: "true_false" },
        { name: "Bloco B", weight: 2, penalty: 1, minScore: null, format: "true_false" },
      ],
      minTotal: 4,
    });
  });

  it("scales a reduced simulado: counts, time and minimums", async () => {
    const result = await createBankMock(b.id, userExam, { size: { kind: "reduced", questions: 2 }, disciplines: [[subjectA], [subjectB]] });
    if ("error" in result) throw new Error(result.error);
    expect((await itemsOf(result.id)).map((i) => i.block)).toEqual([0, 1]);
    const { data: mock } = await b.client.from("mock_exams").select("duration_minutes, rules").eq("id", result.id).single();
    expect(mock!.duration_minutes).toBe(20);
    const rules = mock!.rules as { blocks: { minScore: number | null }[]; minTotal: number };
    expect(rules.blocks[0].minScore).toBe(0.67);
    expect(rules.minTotal).toBe(1.71);
  });

  it("asks for the matérias of a block, and reports what the bank lacks", async () => {
    const missing = await createBankMock(b.id, userExam, { disciplines: [[subjectA], []] });
    expect(missing).toEqual({ error: "Escolha as matérias do bloco “Bloco B”." });

    const result = await createBankMock(b.id, bareUserExam, { custom: { questions: 10, format: "true_false", penalty: 1 }, durationMinutes: null });
    if ("error" in result) throw new Error(result.error);
    expect(result.shortages).toEqual([{ block: 0, name: "Prova", missing: 4 }]);
    const ids = (await itemsOf(result.id)).map((i) => i.question_id!);
    expect(new Set(ids)).toEqual(new Set(allowed.keys()));
    const { data: mock } = await b.client.from("mock_exams").select("title, duration_minutes, rules").eq("id", result.id).single();
    expect(mock).toMatchObject({ title: "Simulado de 6 questões", duration_minutes: null });
    expect((mock!.rules as { blocks: { penalty: number }[] }).blocks[0].penalty).toBe(1);
  });

  it("refuses a concurso that is not the person's", async () => {
    const other = await createBankMock(a.id, userExam);
    expect(other).toEqual({ error: "Concurso não encontrado." });
  });
});

describe("createPriorMock and createSheetMock", () => {
  it("takes a published prior exam's readable questions in number order", async () => {
    const result = await createPriorMock(b.id, { userExamId: userExam, priorExamId: examTf, mode: "questions", durationMinutes: 30 });
    if ("error" in result) throw new Error(result.error);
    const items = await itemsOf(result.id);
    // The hidden question is not readable; the annulled one stays (a point for everyone).
    expect(items).toHaveLength(7);
    const { data: mock } = await b.client.from("mock_exams").select("kind, prior_exam_id, rules").eq("id", result.id).single();
    expect(mock).toMatchObject({ kind: "prior", prior_exam_id: examTf });
    expect((mock!.rules as { blocks: { penalty: number }[] }).blocks[0].penalty).toBe(1);
  });

  it("makes an answer sheet as long as the exam, graded from the exam by number", async () => {
    const result = await createPriorMock(b.id, { userExamId: userExam, priorExamId: examTf, mode: "sheet", penalty: 0, durationMinutes: null });
    if ("error" in result) throw new Error(result.error);
    const items = await itemsOf(result.id);
    // Up to the highest number (8), the hidden question's number included.
    expect(items).toHaveLength(8);
    expect(items.every((i) => i.question_id === null)).toBe(true);

    await b.client.rpc("start_mock_exam", { target: result.id });
    await b.client.from("mock_exam_items").update({ choice: "C" }).eq("mock_exam_id", result.id).eq("position", 1);
    await b.client.rpc("finish_mock_exam", { target: result.id });
    const graded = await b.client.from("mock_exam_items").select("position, answer, correct, annulled").eq("mock_exam_id", result.id).order("position");
    expect(graded.data![0]).toEqual({ position: 1, answer: "C", correct: true, annulled: false });
    expect(graded.data![4]).toMatchObject({ annulled: true });
  });

  it("creates a sheet beside the person's own PDF, with the key typed later", async () => {
    const outside = await createSheetMock(b.id, { userExamId: userExam, path: `${a.id}/x.pdf`, questions: 3, format: "true_false", durationMinutes: null });
    expect(outside).toEqual({ error: "Envie o PDF da prova." });

    const path = `${b.id}/${randomUUID()}.pdf`;
    const up = await b.client.storage.from("simulados").upload(path, new Blob(["%PDF-1.4\n"], { type: "application/pdf" }));
    expect(up.error).toBeNull();
    const result = await createSheetMock(b.id, { userExamId: userExam, path, questions: 3, format: "true_false", key: "1 C 3 E", durationMinutes: 10 });
    if ("error" in result) throw new Error(result.error);
    const { data: mock } = await b.client.from("mock_exams").select("kind, sheet_path, sheet_key, sheet_format, duration_minutes").eq("id", result.id).single();
    expect(mock).toEqual({ kind: "sheet", sheet_path: path, sheet_key: ["C", "", "E"], sheet_format: "true_false", duration_minutes: 10 });
    expect(await itemsOf(result.id)).toHaveLength(3);
  });
});
