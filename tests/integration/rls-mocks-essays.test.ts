import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Simulados and discursiva (stage 6): private; answers change only while the exam is open; grading and the bank
// answers come from the database at finish, never from the client.

let a: TestUser;
let b: TestUser;
let userExamA: string;
const questions: string[] = [];

async function newUserExam(user: TestUser) {
  const exam = await user.client.from("exams").insert({ title: "Simulado" }).select("id").single();
  if (exam.error) throw exam.error;
  const role = await user.client.from("exam_roles").insert({ exam_id: exam.data.id, name: "Cargo" }).select("id").single();
  if (role.error) throw role.error;
  const mine = await user.client.from("user_exams").insert({ exam_id: exam.data.id, role_id: role.data.id }).select("id").single();
  if (mine.error) throw mine.error;
  return mine.data.id;
}

beforeAll(async () => {
  a = await createTestUser("mock-a");
  b = await createTestUser("mock-b");
  userExamA = await newUserExam(a);
  await newUserExam(b);
  for (const [format, answer] of [
    ["true_false", "C"],
    ["true_false", "E"],
    ["multiple_choice", "B"],
  ] as const) {
    const q = await a.client
      .from("questions")
      .insert({ origin: "manual", owner_id: a.id, format, statement: `Questão ${answer}`, options: format === "multiple_choice" ? [{ letter: "A", text: "a" }, { letter: "B", text: "b" }] : [], answer })
      .select("id")
      .single();
    if (q.error) throw q.error;
    questions.push(q.data.id);
  }
});

afterAll(async () => {
  await deleteTestUser(a);
  await deleteTestUser(b);
});

describe("simulados", () => {
  let mockId: string;

  it("are created with items before starting and stay private", async () => {
    const mock = await a.client
      .from("mock_exams")
      .insert({ user_exam_id: userExamA, kind: "bank", title: "Simulado 1", duration_minutes: 60, rules: { blocks: [] } })
      .select("id")
      .single();
    expect(mock.error).toBeNull();
    mockId = mock.data!.id;
    const items = await a.client.from("mock_exam_items").insert(questions.map((question_id, i) => ({ mock_exam_id: mockId, position: i + 1, question_id })));
    expect(items.error).toBeNull();

    expect((await b.client.from("mock_exams").select("id").eq("id", mockId)).data).toEqual([]);
    expect((await b.client.from("mock_exam_items").select("id").eq("mock_exam_id", mockId)).data).toEqual([]);
    expect((await anonClient().from("mock_exams").select("id")).data ?? []).toEqual([]);
    const intrude = await b.client.from("mock_exam_items").insert({ mock_exam_id: mockId, position: 9, question_id: questions[0] });
    expect(intrude.error).not.toBeNull();
    const foreign = await b.client.from("mock_exams").insert({ user_exam_id: userExamA, kind: "bank", title: "x" });
    expect(foreign.error).not.toBeNull();
  });

  it("take answers only while open, and never the grading columns", async () => {
    const early = await a.client.from("mock_exam_items").update({ choice: "C" }).eq("mock_exam_id", mockId).eq("position", 1).select("id");
    expect(early.data).toEqual([]);

    const started = await a.client.rpc("start_mock_exam", { target: mockId });
    expect(started.error).toBeNull();
    expect(new Date(started.data!).getTime()).toBeGreaterThan(Date.now() + 50 * 60_000);
    const again = await a.client.rpc("start_mock_exam", { target: mockId });
    expect(again.data).toBe(started.data);
    expect((await b.client.rpc("start_mock_exam", { target: mockId })).error).not.toBeNull();

    for (const [position, choice] of [
      [1, "C"],
      [2, "C"],
    ] as const) {
      const r = await a.client.from("mock_exam_items").update({ choice, marked: position === 2 }).eq("mock_exam_id", mockId).eq("position", position).select("id");
      expect(r.data).toHaveLength(1);
    }
    const forged = await a.client.from("mock_exam_items").update({ correct: true } as never).eq("mock_exam_id", mockId).select("id");
    expect(forged.error).not.toBeNull();
    const late = await a.client.from("mock_exam_items").insert({ mock_exam_id: mockId, position: 9, question_id: questions[0] });
    expect(late.error).not.toBeNull();
    const peek = await a.client.from("mock_exam_items").select("answer, correct").eq("mock_exam_id", mockId).eq("position", 1).single();
    expect(peek.data).toEqual({ answer: null, correct: null });
  });

  it("grade at finish, record the bank answers once, then lock", async () => {
    expect((await b.client.rpc("finish_mock_exam", { target: mockId })).error).not.toBeNull();
    const done = await a.client.rpc("finish_mock_exam", { target: mockId });
    expect(done.error).toBeNull();
    const items = await a.client.from("mock_exam_items").select("position, choice, answer, correct, annulled").eq("mock_exam_id", mockId).order("position");
    expect(items.data).toEqual([
      { position: 1, choice: "C", answer: "C", correct: true, annulled: false },
      { position: 2, choice: "C", answer: "E", correct: false, annulled: false },
      { position: 3, choice: null, answer: "B", correct: null, annulled: false },
    ]);
    const answers = await a.client.from("question_answers").select("question_id, correct, first_attempt").in("question_id", questions);
    expect(answers.data).toHaveLength(2);
    expect(answers.data!.every((r) => r.first_attempt)).toBe(true);

    await a.client.rpc("finish_mock_exam", { target: mockId });
    expect((await a.client.from("question_answers").select("id").in("question_id", questions)).data).toHaveLength(2);
    const after = await a.client.from("mock_exam_items").update({ choice: "E" }).eq("mock_exam_id", mockId).eq("position", 2).select("id");
    expect(after.data).toEqual([]);
  });

  it("grade an answer sheet by the typed key, again when the key changes", async () => {
    const sheet = await a.client
      .from("mock_exams")
      .insert({ user_exam_id: userExamA, kind: "sheet", title: "Folha", sheet_format: "true_false", sheet_key: ["C", "", "X"] })
      .select("id")
      .single();
    expect(sheet.error).toBeNull();
    const id = sheet.data!.id;
    await a.client.from("mock_exam_items").insert([1, 2, 3].map((position) => ({ mock_exam_id: id, position })));
    await a.client.rpc("start_mock_exam", { target: id });
    for (const position of [1, 2, 3]) await a.client.from("mock_exam_items").update({ choice: "C" }).eq("mock_exam_id", id).eq("position", position);
    await a.client.rpc("finish_mock_exam", { target: id });
    const read = async () => (await a.client.from("mock_exam_items").select("answer, correct, annulled").eq("mock_exam_id", id).order("position")).data;
    expect(await read()).toEqual([
      { answer: "C", correct: true, annulled: false },
      { answer: null, correct: null, annulled: false },
      { answer: null, correct: null, annulled: true },
    ]);
    const typed = await a.client.from("mock_exams").update({ sheet_key: ["C", "E", "X"] }).eq("id", id);
    expect(typed.error).toBeNull();
    expect((await read())![1]).toEqual({ answer: "E", correct: false, annulled: false });
  });

  it("keep sheet PDFs in the owner's folder", async () => {
    const outside = await a.client.from("mock_exams").insert({ user_exam_id: userExamA, kind: "sheet", title: "x", sheet_path: `${b.id}/x.pdf` });
    expect(outside.error).not.toBeNull();
    const upload = await a.client.storage.from("simulados").upload(`${a.id}/prova.pdf`, new Blob(["%PDF-1.4"], { type: "application/pdf" }));
    expect(upload.error).toBeNull();
    expect((await b.client.storage.from("simulados").download(`${a.id}/prova.pdf`)).error).not.toBeNull();
    expect((await b.client.storage.from("simulados").list(a.id)).data ?? []).toEqual([]);
    const intrude = await b.client.storage.from("simulados").upload(`${a.id}/b.pdf`, new Blob(["%PDF-1.4"], { type: "application/pdf" }));
    expect(intrude.error).not.toBeNull();
  });
});

describe("discursiva", () => {
  it("keeps themes and attempts private; text is frozen once submitted; correction only by the server", async () => {
    const prompt = await a.client
      .from("essay_prompts")
      .insert({ user_exam_id: userExamA, title: "Tema", statement: "Disserte sobre X.", max_lines: 30 })
      .select("id")
      .single();
    expect(prompt.error).toBeNull();
    expect((await b.client.from("essay_prompts").select("id").eq("id", prompt.data!.id)).data).toEqual([]);
    const foreign = await b.client.from("essay_prompts").insert({ user_exam_id: userExamA, title: "x", statement: "x" });
    expect(foreign.error).not.toBeNull();
    const crossed = await b.client.from("essay_attempts").insert({ prompt_id: prompt.data!.id });
    expect(crossed.error).not.toBeNull();

    const attempt = await a.client.from("essay_attempts").insert({ prompt_id: prompt.data!.id }).select("id").single();
    expect(attempt.error).toBeNull();
    const id = attempt.data!.id;
    expect((await a.client.from("essay_attempts").update({ text: "Rascunho" }).eq("id", id).select("id")).data).toHaveLength(1);
    expect((await b.client.from("essay_attempts").update({ text: "invasão" }).eq("id", id).select("id")).data).toEqual([]);
    const forged = await a.client.from("essay_attempts").update({ correction: { total: 100 } } as never).eq("id", id);
    expect(forged.error).not.toBeNull();
    await a.client.from("essay_attempts").update({ text: "Final", submitted_at: new Date().toISOString() }).eq("id", id);
    expect((await a.client.from("essay_attempts").update({ text: "mudei" }).eq("id", id).select("id")).data).toEqual([]);
    const saved = await adminClient().from("essay_attempts").update({ correction: { total: 7 } }).eq("id", id);
    expect(saved.error).toBeNull();
    expect((await a.client.from("essay_attempts").select("text, correction").eq("id", id).single()).data).toEqual({ text: "Final", correction: { total: 7 } });
  });
});
