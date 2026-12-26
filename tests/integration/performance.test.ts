import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Desempenho queries (src/lib/performance/queries.ts) against the real schema: first answers with subject and
// assunto names, done blocks of one concurso, pending errors per subject, own material links per edital topic.

let a: TestUser;
let userExam: string;
let roleId: string;
let topicId: string;
let subjectId: string;
let subjectTopicId: string;
let questionId: string;

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => a.client }));

beforeAll(async () => {
  a = await createTestUser("perf");
  const c = a.client;
  const exam = await c.from("exams").insert({ title: "Desempenho" }).select("id").single();
  if (exam.error) throw exam.error;
  const role = await c.from("exam_roles").insert({ exam_id: exam.data.id, name: "Analista" }).select("id").single();
  if (role.error) throw role.error;
  roleId = role.data.id;
  const topics = await c
    .from("edital_topics")
    .insert([
      { role_id: roleId, discipline: "Direito Administrativo", text: "Atos administrativos", position: 0 },
      { role_id: roleId, discipline: "Direito Administrativo", text: "Licitações", position: 1 },
    ])
    .select("id, subject_id, position");
  if (topics.error) throw topics.error;
  const first = topics.data.find((t) => t.position === 0)!;
  topicId = first.id;
  subjectId = first.subject_id!;
  subjectTopicId = (await c.rpc("ensure_subject_topic", { target_subject: subjectId, topic_name: "Atos administrativos" })).data!;
  expect((await c.from("edital_topics").update({ subject_topic_id: subjectTopicId }).eq("id", topicId)).error).toBeNull();
  const ue = await c.from("user_exams").insert({ exam_id: exam.data.id, role_id: roleId }).select("id").single();
  if (ue.error) throw ue.error;
  userExam = ue.data.id;

  const q = await c
    .from("questions")
    .insert({ origin: "manual", owner_id: a.id, format: "multiple_choice", statement: "Qual?", options: [{ letter: "A", text: "a" }, { letter: "B", text: "b" }], answer: "A", subject_id: subjectId, subject_topic_id: subjectTopicId })
    .select("id")
    .single();
  if (q.error) throw q.error;
  questionId = q.data.id;
  expect((await c.from("question_answers").insert({ question_id: q.data.id, choice: "B" })).error).toBeNull();
  expect((await c.from("question_answers").insert({ question_id: q.data.id, choice: "A" })).error).toBeNull();

  const material = await c.from("materials").insert({ kind: "note", title: "Atos", content: "nota" }).select("id").single();
  if (material.error) throw material.error;
  expect((await c.from("material_topics").insert({ material_id: material.data.id, topic_id: topicId })).error).toBeNull();

  const schedule = await c.from("schedules").insert({ user_exam_id: userExam }).select("id").single();
  if (schedule.error) throw schedule.error;
  const session = await c.from("schedule_sessions").insert({ schedule_id: schedule.data.id, date: "2026-12-21" }).select("id").single();
  if (session.error) throw session.error;
  const done = await c.from("schedule_blocks").insert({ session_id: session.data.id, discipline: "Adm", title: "Atos", position: 0 }).select("id").single();
  const open = await c.from("schedule_blocks").insert({ session_id: session.data.id, discipline: "Adm", title: "Licitações", position: 1 }).select("id").single();
  if (done.error || open.error) throw done.error ?? open.error;
  expect((await c.from("schedule_blocks").update({ done_at: new Date().toISOString() }).eq("id", done.data.id)).error).toBeNull();
  const second = topics.data.find((t) => t.position === 1)!;
  expect(
    (await c.from("schedule_block_topics").insert([
      { block_id: done.data.id, topic_id: topicId },
      { block_id: open.data.id, topic_id: second.id },
    ])).error,
  ).toBeNull();
});

afterAll(async () => {
  await deleteTestUser(a);
});

describe("performance queries", () => {
  it("reads only the first answer, with subject and assunto names", async () => {
    const { firstAnswers } = await import("@/lib/performance/queries");
    const { facts, capped } = await firstAnswers(a.id, new Date());
    expect(capped).toBe(false);
    expect(facts).toHaveLength(1);
    expect(facts[0]).toMatchObject({ correct: false, subjectId, subjectName: "Direito Administrativo", topicId: subjectTopicId, topicName: "Atos administrativos" });
  });

  it("finds own material links, done blocks and pending errors", async () => {
    const { editalTopics, doneTopicIds, pendingErrorsBySubject, coverageTopics, firstAnswers } = await import("@/lib/performance/queries");
    const topics = await editalTopics(roleId);
    expect(topics.map((t) => t.hasMaterial)).toEqual([true, false]);
    const done = await doneTopicIds(userExam);
    expect([...done]).toEqual([topicId]);
    const { bySubject, total } = await pendingErrorsBySubject();
    // The last answer was right: the error is no longer pending.
    expect(total).toBe(0);
    expect(bySubject.size).toBe(0);
    const { facts } = await firstAnswers(a.id, new Date());
    const rows = coverageTopics(topics, done, facts);
    expect(rows.map((r) => [r.hasMaterial, r.blockDone, r.answered])).toEqual([
      [true, true, true],
      [false, false, null],
    ]);
  });

  it("leaves out the questions the person reported (spec §4.5)", async () => {
    const { firstAnswers } = await import("@/lib/performance/queries");
    expect((await a.client.from("question_reports").insert({ question_id: questionId, reason: "enunciado ambíguo" })).error).toBeNull();
    const { facts } = await firstAnswers(a.id, new Date());
    expect(facts).toEqual([]);
  });
});
