import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Question bank: an exam is private to its uploader while being checked, shared once published; the official
// answer is never readable before answering; answers, marks and lists are private; numbers others see are anonymous.

let a: TestUser;
let b: TestUser;
let bancaId: string;
let examId: string;
let mcId: string;
let tfId: string;
const pdf = new Blob(["%PDF-1.4\n%test\n"], { type: "application/pdf" });
const sha = () => Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");

beforeAll(async () => {
  a = await createTestUser("qa");
  b = await createTestUser("qb");
  const banca = await a.client.rpc("ensure_banca", { banca_name: `Banca Teste ${Date.now()}` });
  if (banca.error) throw banca.error;
  bancaId = banca.data!;
  const path = `${a.id}/prova-${Date.now()}.pdf`;
  const up = await a.client.storage.from("provas").upload(path, pdf);
  if (up.error) throw up.error;
  const exam = await a.client
    .from("prior_exams")
    .insert({
      banca_id: bancaId,
      year: 2025,
      organization: "Órgão",
      role: "Analista",
      format: "multiple_choice",
      booklet_path: path,
      booklet_sha256: sha(),
    })
    .select("id")
    .single();
  if (exam.error) throw exam.error;
  examId = exam.data.id;
  const subject = await a.client.rpc("ensure_subject", { subject_name: "Direito Administrativo" });
  const questions = await a.client
    .from("questions")
    .insert([
      {
        origin: "original",
        prior_exam_id: examId,
        number: 1,
        format: "multiple_choice",
        statement: "Enunciado um",
        options: [{ letter: "A", text: "a" }, { letter: "B", text: "b" }],
        answer: "B",
        subject_id: subject.data,
      },
      { origin: "original", prior_exam_id: examId, number: 2, format: "true_false", statement: "Item dois", options: [], answer: "C", subject_id: null },
    ])
    .select("id, number");
  if (questions.error) throw questions.error;
  mcId = questions.data.find((q) => q.number === 1)!.id;
  tfId = questions.data.find((q) => q.number === 2)!.id;
});

afterAll(async () => {
  await deleteTestUser(a);
  await deleteTestUser(b);
  // The banca outlives the accounts: remove it with whatever still points to it.
  if (bancaId) {
    await adminClient().from("prior_exams").delete().eq("banca_id", bancaId);
    await adminClient().from("bancas").delete().eq("id", bancaId);
  }
});

describe("prior exams and questions", () => {
  it("only point at files in the uploader's own folder", async () => {
    // The provas bucket lets whoever sees an exam read its booklet and answer key.
    const exam = {
      banca_id: bancaId,
      year: 2024,
      organization: "Órgão",
      role: "Analista",
      format: "multiple_choice" as const,
      booklet_path: `${b.id}/caderno.pdf`,
      booklet_sha256: sha(),
    };
    const foreignKey = await b.client.from("prior_exams").insert({ ...exam, answer_key_path: `${a.id}/gabarito.pdf` }).select("id");
    expect(foreignKey.error?.code).toBe("42501");
    const foreignBooklet = await b.client.from("prior_exams").insert({ ...exam, booklet_path: `${a.id}/caderno.pdf` }).select("id");
    expect(foreignBooklet.error?.code).toBe("42501");
    const own = await b.client.from("prior_exams").insert(exam).select("id").single();
    expect(own.error).toBeNull();
    const moved = await b.client.from("prior_exams").update({ answer_key_path: `${a.id}/gabarito.pdf` }).eq("id", own.data!.id).select("id");
    expect(moved.error?.code).toBe("42501");
    await adminClient().from("prior_exams").delete().eq("id", own.data!.id);
  });

  it("stay with the uploader while in review", async () => {
    expect((await b.client.from("prior_exams").select("id").eq("id", examId)).data).toEqual([]);
    expect((await b.client.from("questions").select("id").eq("prior_exam_id", examId)).data).toEqual([]);
    const file = await b.client.storage.from("provas").download((await a.client.from("prior_exams").select("booklet_path").eq("id", examId).single()).data!.booklet_path);
    expect(file.error).not.toBeNull();
    expect((await anonClient().from("questions").select("id")).data ?? []).toEqual([]);
  });

  it("cannot be added to someone else's exam", async () => {
    const r = await b.client.from("questions").insert({ origin: "original", prior_exam_id: examId, number: 3, format: "multiple_choice", statement: "x" });
    expect(r.error).not.toBeNull();
  });

  it("never expose the official answer through select", async () => {
    const r = await a.client.from("questions").select("answer").eq("id", mcId);
    expect(r.error).not.toBeNull();
  });

  it("are shared once published, and then only admins edit them", async () => {
    const pub = await a.client.from("prior_exams").update({ status: "published" }).eq("id", examId).select("published_at").single();
    expect(pub.error).toBeNull();
    expect(pub.data!.published_at).not.toBeNull();
    expect((await b.client.from("questions").select("id").eq("prior_exam_id", examId)).data?.length).toBe(2);
    const path = (await b.client.from("prior_exams").select("booklet_path").eq("id", examId).single()).data!.booklet_path;
    expect((await b.client.storage.from("provas").download(path)).error).toBeNull();
    const edit = await a.client.from("questions").update({ statement: "mudado" }).eq("id", mcId).select("id");
    expect(edit.data).toEqual([]);
    const back = await a.client.from("prior_exams").update({ status: "review" }).eq("id", examId).select("id");
    expect(back.data).toEqual([]);
  });

  it("keep a published booklet in Storage, even for its uploader", async () => {
    const path = (await a.client.from("prior_exams").select("booklet_path").eq("id", examId).single()).data!.booklet_path;
    await a.client.storage.from("provas").remove([path]);
    expect((await b.client.storage.from("provas").download(path)).error).toBeNull();
  });

  it("hide originals when an admin hides the banca", async () => {
    await adminClient().from("bancas").update({ originals_hidden: true }).eq("id", bancaId);
    expect((await b.client.from("questions").select("id").eq("prior_exam_id", examId)).data).toEqual([]);
    await adminClient().from("bancas").update({ originals_hidden: false }).eq("id", bancaId);
    expect((await b.client.from("questions").select("id").eq("prior_exam_id", examId)).data?.length).toBe(2);
  });
});

describe("answers", () => {
  it("reveal the answer key only after answering, graded by the server", async () => {
    expect((await b.client.rpc("question_answer_key", { question_ids: [mcId] })).data).toEqual([]);
    const wrong = await b.client.from("question_answers").insert({ question_id: mcId, choice: "A" }).select("correct, first_attempt").single();
    expect(wrong.data).toEqual({ correct: false, first_attempt: true });
    const key = await b.client.rpc("question_answer_key", { question_ids: [mcId] });
    expect(key.data?.[0]?.answer).toBe("B");
    const again = await b.client.from("question_answers").insert({ question_id: mcId, choice: "B" }).select("correct, first_attempt").single();
    expect(again.data).toEqual({ correct: true, first_attempt: false });
  });

  it("accept only C or E on certo/errado items", async () => {
    expect((await b.client.from("question_answers").insert({ question_id: tfId, choice: "A" })).error).not.toBeNull();
    expect((await b.client.from("question_answers").insert({ question_id: tfId, choice: "C" }).select("correct").single()).data?.correct).toBe(true);
  });

  it("cannot be forged as correct", async () => {
    const r = await b.client.from("question_answers").insert({ question_id: mcId, choice: "A", correct: true } as never);
    expect(r.error).not.toBeNull();
  });

  it("stay private, while the per-question numbers are anonymous", async () => {
    expect((await a.client.from("question_answers").select("id").eq("question_id", mcId)).data).toEqual([]);
    const stats = await a.client.from("question_stats").select("first_answers, first_correct").eq("question_id", mcId).single();
    expect(stats.data).toEqual({ first_answers: 1, first_correct: 0 });
  });
});

describe("marks, lists and ranking", () => {
  it("count difficult marks without saying who", async () => {
    await b.client.from("question_marks").insert({ question_id: mcId, difficult: true, note: "pegadinha" });
    expect((await a.client.from("question_marks").select("note").eq("question_id", mcId)).data).toEqual([]);
    expect((await a.client.from("question_stats").select("difficult").eq("question_id", mcId).single()).data?.difficult).toBe(1);
    await b.client.from("question_marks").update({ difficult: false }).eq("question_id", mcId);
    expect((await a.client.from("question_stats").select("difficult").eq("question_id", mcId).single()).data?.difficult).toBe(0);
  });

  it("keep lists private and closed to other people's items", async () => {
    const list = await b.client.from("question_lists").insert({ name: "Minha lista" }).select("id").single();
    expect(list.error).toBeNull();
    expect((await a.client.from("question_lists").select("id").eq("id", list.data!.id)).data).toEqual([]);
    const intrude = await a.client.from("question_list_items").insert({ list_id: list.data!.id, question_id: mcId });
    expect(intrude.error).not.toBeNull();
    expect((await b.client.from("question_list_items").insert({ list_id: list.data!.id, question_id: mcId })).error).toBeNull();
  });

  it("ranks first attempts and leaves out who opted out", async () => {
    const answered = await b.client.rpc("ranking", { kind: "answered" });
    expect(answered.error).toBeNull();
    const mine = answered.data!.find((r) => r.is_me);
    expect(mine).toMatchObject({ answered: 2, correct: 1, listed: true });
    expect(answered.data!.some((r) => r.display_name === "Teste QB" && !r.is_me)).toBe(false);
    expect((await a.client.rpc("ranking", { kind: "answered" })).data!.some((r) => r.display_name === "Teste QB")).toBe(true);
    await b.client.from("profiles").update({ ranking_opt_out: true }).eq("id", b.id);
    expect((await a.client.rpc("ranking", { kind: "answered" })).data!.some((r) => r.display_name === "Teste QB")).toBe(false);
    const self = (await b.client.rpc("ranking", { kind: "answered" })).data!.find((r) => r.is_me);
    expect(self).toMatchObject({ listed: false, place: null });
  });

  it("count only the shared bank: questions typed in by hand do not", async () => {
    // Whoever types a question in sets its answer key, so it would be a free way up the ranking.
    const answered = async () => (await a.client.rpc("ranking", { kind: "answered" })).data!.find((r) => r.is_me)?.answered ?? 0;
    const before = await answered();
    const own = await a.client
      .from("questions")
      .insert({ origin: "manual", owner_id: a.id, format: "true_false", statement: "Questão fácil feita por mim.", answer: "C" })
      .select("id")
      .single();
    if (own.error) throw own.error;
    expect((await a.client.from("question_answers").insert({ question_id: own.data.id, choice: "C" })).error).toBeNull();
    expect(await answered()).toBe(before);
    await a.client.from("questions").delete().eq("id", own.data.id);
  });

  it("a report leaves the ranking only once the admin accepts it", async () => {
    // b's first answers: mcId wrong, tfId right. Reporting the wrong one must not raise the accuracy by itself.
    await b.client.from("profiles").update({ ranking_opt_out: false }).eq("id", b.id);
    const mine = async () => (await b.client.rpc("ranking", { kind: "answered" })).data!.find((r) => r.is_me);
    expect(await mine()).toMatchObject({ answered: 2, correct: 1 });

    const report = await b.client.from("question_reports").insert({ question_id: mcId, reason: "gabarito errado" }).select("id").single();
    if (report.error) throw report.error;
    expect(await mine()).toMatchObject({ answered: 2, correct: 1 });
    expect((await a.client.from("question_reports").select("id")).data).toEqual([]);

    // Only the admin closes a report: the reporter cannot accept their own.
    const selfAccept = await b.client.from("question_reports").update({ accepted: true, resolved_at: new Date().toISOString() }).eq("id", report.data.id).select("id");
    expect(selfAccept.data ?? []).toEqual([]);
    expect(await mine()).toMatchObject({ answered: 2, correct: 1 });

    const accepted = await adminClient().from("question_reports").update({ accepted: true, resolved_at: new Date().toISOString() }).eq("id", report.data.id);
    expect(accepted.error).toBeNull();
    expect(await mine()).toMatchObject({ answered: 1, correct: 1 });

    // An accepted report stays: withdrawing it would put the question back.
    expect((await b.client.from("question_reports").delete().eq("id", report.data.id).select("id")).data).toEqual([]);
  });
});

describe("search and error notebook", () => {
  it("filter by the caller's own history and hide annulled questions by default", async () => {
    // b answered mcId wrong then right, and tfId right (reported later).
    const all = await b.client.rpc("search_questions", { f: { exam: examId } });
    expect(all.error).toBeNull();
    expect(all.data!.map((r) => r.id).sort()).toEqual([mcId, tfId].sort());
    expect(Number(all.data![0].total)).toBe(2);
    const right = await b.client.rpc("search_questions", { f: { exam: examId, situation: "right" } });
    expect(right.data!.length).toBe(2);
    const unanswered = await a.client.rpc("search_questions", { f: { exam: examId, situation: "unanswered" } });
    expect(unanswered.data!.length).toBe(2);
    const text = await b.client.rpc("search_questions", { f: { exam: examId, q: "enunciado" } });
    expect(text.data!.map((r) => r.id)).toEqual([mcId]);
    const format = await b.client.rpc("search_questions", { f: { exam: examId, format: "true_false" } });
    expect(format.data!.map((r) => r.id)).toEqual([tfId]);
    const other = "00000000-0000-4000-8000-000000000000";
    expect((await b.client.rpc("search_questions", { f: { exam: examId, scope_banca: other } })).data).toEqual([]);
    expect((await b.client.rpc("search_questions", { f: { exam: examId, scope_banca: bancaId } })).data!.length).toBe(2);
  });

  it("list every question answered wrong, pending until redone right", async () => {
    const notebook = await b.client.rpc("error_notebook");
    expect(notebook.error).toBeNull();
    expect(notebook.data).toEqual([expect.objectContaining({ question_id: mcId, wrong_count: 1, pending: false })]);
    await b.client.from("question_answers").insert({ question_id: mcId, choice: "A" });
    const again = await b.client.rpc("error_notebook");
    expect(again.data).toEqual([expect.objectContaining({ question_id: mcId, wrong_count: 2, pending: true })]);
    expect((await a.client.rpc("error_notebook")).data).toEqual([]);
  });
});

describe("account deletion", () => {
  it("works with own questions marked as difficult", async () => {
    const c = await createTestUser("qc");
    const own = await c.client
      .from("questions")
      .insert({ origin: "manual", owner_id: c.id, format: "true_false", statement: "Minha", options: [], answer: "E" })
      .select("id")
      .single();
    expect(own.error).toBeNull();
    expect((await c.client.from("question_marks").insert({ question_id: own.data!.id, difficult: true })).error).toBeNull();
    expect((await c.client.from("question_marks").insert({ question_id: mcId, difficult: true })).error).toBeNull();
    const before = (await adminClient().from("question_stats").select("difficult").eq("question_id", mcId).single()).data!.difficult;
    expect((await adminClient().auth.admin.deleteUser(c.id)).error).toBeNull();
    const after = (await adminClient().from("question_stats").select("difficult").eq("question_id", mcId).single()).data!.difficult;
    expect(after).toBe(before - 1);
  });
});
