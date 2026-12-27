import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Own questions proposed to the bank (decision 0016): only an admin accepts or rejects; accepted, the same row becomes
// a shared question (origin 'community') credited to its author, who is notified either way. The ranking counts it for
// everyone but the author, and only answers given after the acceptance.

let author: TestUser;
let other: TestUser;
let admin: TestUser;
let subjectId: string;
let questionId: string;

const updatedAt = async () => (await adminClient().from("questions").select("updated_at").eq("id", questionId).single()).data!.updated_at;
const review = (user: TestUser, accept: boolean, seen: string) =>
  user.client.rpc("review_question_proposal", { question_id: questionId, accept, seen_updated_at: seen });
const notices = async () =>
  ((await author.client.from("notifications").select("title, href").eq("kind", "question_proposal").order("created_at")).data ?? []).map((n) => n.title);
const myRanking = async (user: TestUser) => (await user.client.rpc("ranking", { kind: "answered" })).data!.find((r) => r.is_me);
const propose = () => author.client.from("questions").update({ proposed_at: new Date().toISOString() }).eq("id", questionId).is("proposed_at", null);

beforeAll(async () => {
  author = await createTestUser("pa");
  other = await createTestUser("po");
  admin = await createTestUser("pm");
  const promoted = await adminClient().from("profiles").update({ role: "admin" }).eq("id", admin.id);
  if (promoted.error) throw promoted.error;
  subjectId = (await author.client.rpc("ensure_subject", { subject_name: "Direito Administrativo" })).data!;
  const created = await author.client
    .from("questions")
    .insert({
      origin: "manual",
      owner_id: author.id,
      format: "true_false",
      statement: `Julgue: a proposta ao banco passa pela revisão de um administrador (${Date.now()}).`,
      answer: "C",
      explanation: "Explicação do autor.",
      subject_id: subjectId,
    })
    .select("id")
    .single();
  if (created.error) throw created.error;
  questionId = created.data.id;
  expect((await propose()).error).toBeNull();
});

afterAll(async () => {
  if (questionId) await adminClient().from("questions").delete().eq("id", questionId);
  await deleteTestUser(author);
  await deleteTestUser(other);
  await deleteTestUser(admin);
});

describe("a proposed question", () => {
  it("stays private to its author until reviewed", async () => {
    expect((await other.client.from("questions").select("id").eq("id", questionId)).data).toEqual([]);
    expect((await admin.client.from("questions").select("id").eq("id", questionId)).data).toHaveLength(1);
  });

  it("is reviewed only by an admin; the author cannot make it shared by hand", async () => {
    const seen = await updatedAt();
    for (const user of [author, other]) expect((await review(user, true, seen)).error?.code).toBe("42501");
    const forged = await author.client.from("questions").update({ origin: "community", owner_id: null } as never).eq("id", questionId);
    expect(forged.error).not.toBeNull();
    const inserted = await author.client
      .from("questions")
      .insert({ origin: "community", owner_id: null, format: "true_false", statement: "Julgue: forjada.", answer: "C" })
      .select("id");
    expect(inserted.error).not.toBeNull();
  });

  it("is not reviewed if the author changed it after the admin opened it", async () => {
    const stale = await updatedAt();
    expect((await author.client.from("questions").update({ explanation: "Explicação revista pelo autor." }).eq("id", questionId)).error).toBeNull();
    expect((await review(admin, true, stale)).error?.code).toBe("40001");
    expect((await adminClient().from("questions").select("origin").eq("id", questionId).single()).data!.origin).toBe("manual");
  });

  it("rejected: stays with its author, who is told and may propose again", async () => {
    const rejected = await review(admin, false, await updatedAt());
    expect(rejected.error).toBeNull();
    expect(rejected.data).toBe(true);
    const row = await author.client.from("questions").select("origin, owner_id, proposed_at, proposal_reviewed_at").eq("id", questionId).single();
    expect(row.data).toMatchObject({ origin: "manual", owner_id: author.id, proposed_at: null });
    expect(row.data!.proposal_reviewed_at).not.toBeNull();
    expect(await notices()).toEqual(["Sua questão não entrou no banco"]);
    expect((await other.client.from("questions").select("id").eq("id", questionId)).data).toEqual([]);
    // Nothing to review any more until it is proposed again.
    expect((await review(admin, true, await updatedAt())).data).toBe(false);
    expect((await propose()).error).toBeNull();
  });

  it("accepted: the same question enters the bank, credited to the author, who no longer edits it", async () => {
    // The author answered while it was private; that answer must not count for them.
    expect((await author.client.from("question_answers").insert({ question_id: questionId, choice: "C" })).error).toBeNull();
    const accepted = await review(admin, true, await updatedAt());
    expect(accepted.data).toBe(true);
    const row = await adminClient()
      .from("questions")
      .select("origin, owner_id, created_by, proposal_reviewed_by, proposal_reviewed_at")
      .eq("id", questionId)
      .single();
    expect(row.data).toMatchObject({ origin: "community", owner_id: null, created_by: author.id, proposal_reviewed_by: admin.id });
    expect(await notices()).toEqual(["Sua questão não entrou no banco", "Sua questão entrou no banco"]);

    const edited = await author.client.from("questions").update({ statement: "Julgue: mudada depois de aceita." }).eq("id", questionId).select("id");
    expect(edited.data ?? []).toEqual([]);
    expect((await author.client.from("question_answers").select("id").eq("question_id", questionId)).data).toHaveLength(1);
    expect((await review(admin, false, await updatedAt())).data).toBe(false);
  });

  it("everyone sees, finds, answers and discusses it; it counts in the ranking for others, not for the author", async () => {
    expect((await other.client.from("questions").select("id").eq("id", questionId)).data).toHaveLength(1);
    const found = await other.client.rpc("search_questions", { f: { origin: "community", subjects: [subjectId] } });
    expect((found.data ?? []).map((r) => r.id)).toContain(questionId);
    expect((await other.client.from("question_answers").insert({ question_id: questionId, choice: "E" })).error).toBeNull();
    expect((await other.client.rpc("question_answer_key", { question_ids: [questionId] })).data?.[0]?.answer).toBe("C");
    expect((await other.client.from("forum_posts").insert({ question_id: questionId, body: "Discussão" })).error).toBeNull();
    expect(await myRanking(other)).toMatchObject({ answered: 1, correct: 0 });
    expect(await myRanking(author)).toBeUndefined();
  });
});
