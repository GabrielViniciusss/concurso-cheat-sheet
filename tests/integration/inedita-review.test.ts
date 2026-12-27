import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Inéditas enter the bank pending review (decision 0014): only whoever generated one (created_by) and admins see it
// until an admin approves it; a rejected one stays with its creator only, out of search, ranking and forum.
// Inéditas are inserted with the service role, as src/lib/questions/ineditas.ts does, to avoid calling the AI.

let creator: TestUser;
let other: TestUser;
let admin: TestUser;
let bancaId: string;
let subjectId: string;
let approvedId: string;
let rejectedId: string;

async function insertInedita(statement: string) {
  const { data, error } = await adminClient()
    .from("questions")
    .insert({
      origin: "ai",
      owner_id: null,
      banca_id: bancaId,
      format: "true_false",
      statement,
      options: [],
      answer: "C",
      status: "valid",
      subject_id: subjectId,
      explanation: "Explicação de teste.",
      ai_basis: "Tópico: teste de revisão.",
      created_by: creator.id,
    })
    .select("id, review_status")
    .single();
  if (error) throw error;
  return data;
}

const visibleTo = async (user: TestUser, id: string) => (await user.client.from("questions").select("id").eq("id", id)).data ?? [];
const searchBy = async (user: TestUser) =>
  ((await user.client.rpc("search_questions", { f: { banca: bancaId, origin: "ai" } })).data ?? []).map((r) => r.id).sort();
const myRanking = async (user: TestUser) => (await user.client.rpc("ranking", { kind: "answered" })).data!.find((r) => r.is_me);

beforeAll(async () => {
  creator = await createTestUser("rc");
  other = await createTestUser("ro");
  admin = await createTestUser("ra");
  const promoted = await adminClient().from("profiles").update({ role: "admin" }).eq("id", admin.id);
  if (promoted.error) throw promoted.error;
  const banca = await creator.client.rpc("ensure_banca", { banca_name: `Banca Revisão ${Date.now()}` });
  if (banca.error) throw banca.error;
  bancaId = banca.data!;
  subjectId = (await creator.client.rpc("ensure_subject", { subject_name: "Direito Constitucional" })).data!;
});

afterAll(async () => {
  const service = adminClient();
  if (bancaId) {
    await service.from("questions").delete().eq("banca_id", bancaId).eq("origin", "ai");
    await service.from("bancas").delete().eq("id", bancaId);
  }
  await deleteTestUser(creator);
  await deleteTestUser(other);
  await deleteTestUser(admin);
});

describe("pending inédita", () => {
  it("starts pending even when the server does not say so", async () => {
    const row = await insertInedita("Julgue: a revisão de inéditas é feita por um administrador.");
    expect(row.review_status).toBe("pending");
    approvedId = row.id;
    rejectedId = (await insertInedita("Julgue: uma inédita recusada some para quem a gerou.")).id;
  });

  it("is hidden from everyone else: select, search, answer key, answers, lists, doubts and forum", async () => {
    expect(await visibleTo(other, approvedId)).toEqual([]);
    expect(await searchBy(other)).toEqual([]);
    expect((await other.client.rpc("question_answer_key", { question_ids: [approvedId] })).data).toEqual([]);
    expect((await other.client.from("question_answers").insert({ question_id: approvedId, choice: "C" })).error).not.toBeNull();
    const list = await other.client.from("question_lists").insert({ name: "Lista" }).select("id").single();
    if (list.error) throw list.error;
    expect((await other.client.from("question_list_items").insert({ list_id: list.data.id, question_id: approvedId, position: 0 })).error).not.toBeNull();
    expect((await other.client.from("saved_doubts").insert({ question_id: approvedId, question: "Por quê?", answer: "Porque sim." })).error).not.toBeNull();
    expect((await other.client.from("forum_posts").insert({ question_id: approvedId, body: "Dúvida" })).error).not.toBeNull();
  });

  it("is visible to its creator, who answers it and gets the key, but it has no forum yet", async () => {
    const row = await creator.client.from("questions").select("id, review_status").eq("id", approvedId).single();
    expect(row.data).toEqual({ id: approvedId, review_status: "pending" });
    expect(await searchBy(creator)).toEqual([approvedId, rejectedId].sort());
    for (const id of [approvedId, rejectedId]) {
      const answer = await creator.client.from("question_answers").insert({ question_id: id, choice: "C" });
      expect(answer.error).toBeNull();
    }
    const key = await creator.client.rpc("question_answer_key", { question_ids: [approvedId] });
    expect(key.data).toEqual([{ question_id: approvedId, answer: "C", explanation: "Explicação de teste." }]);
    expect((await creator.client.from("forum_posts").insert({ question_id: approvedId, body: "Dúvida" })).error).not.toBeNull();
  });

  it("does not count in the ranking before approval", async () => {
    expect(await myRanking(creator)).toBeUndefined();
  });

  it("is visible to an admin, who reads the answer", async () => {
    expect(await visibleTo(admin, approvedId)).toHaveLength(1);
    const key = await admin.client.rpc("question_answer_key", { question_ids: [approvedId] });
    expect(key.data?.[0]?.answer).toBe("C");
  });

  it("cannot be reviewed by anyone but an admin", async () => {
    for (const user of [creator, other]) {
      const review = await user.client.rpc("review_ineditas", { question_ids: [approvedId], approve: true });
      expect(review.error?.code).toBe("42501");
    }
    // No update grant on the review columns, not even for the admin's session.
    const forged = await creator.client.from("questions").update({ review_status: "approved" }).eq("id", approvedId);
    expect(forged.error).not.toBeNull();
    expect(await visibleTo(other, approvedId)).toEqual([]);
  });
});

describe("review", () => {
  it("approved: everyone sees it, finds it, discusses it, and it counts in the ranking", async () => {
    const approved = await admin.client.rpc("review_ineditas", { question_ids: [approvedId], approve: true });
    expect(approved.error).toBeNull();
    expect(approved.data).toBe(1);
    const row = await adminClient().from("questions").select("review_status, reviewed_by, reviewed_at").eq("id", approvedId).single();
    expect(row.data).toMatchObject({ review_status: "approved", reviewed_by: admin.id });
    expect(row.data!.reviewed_at).not.toBeNull();

    expect(await visibleTo(other, approvedId)).toHaveLength(1);
    expect(await searchBy(other)).toEqual([approvedId]);
    expect((await other.client.from("question_answers").insert({ question_id: approvedId, choice: "E" })).error).toBeNull();
    const post = await other.client.from("forum_posts").insert({ question_id: approvedId, body: "Discussão" }).select("id").single();
    expect(post.error).toBeNull();
    expect(await myRanking(creator)).toMatchObject({ answered: 1, correct: 1 });
    expect(await myRanking(other)).toMatchObject({ answered: 1, correct: 0 });
  });

  it("an already reviewed inédita is not reviewed again", async () => {
    const again = await admin.client.rpc("review_ineditas", { question_ids: [approvedId], approve: false });
    expect(again.data).toBe(0);
  });

  it("tells whoever generated it, once per review, and nobody else", async () => {
    const notices = await creator.client.from("notifications").select("title, href").eq("kind", "inedita_review");
    expect(notices.data).toEqual([{ title: "Sua inédita foi aprovada", href: `/questoes/${approvedId}` }]);
    expect((await other.client.from("notifications").select("id").eq("kind", "inedita_review")).data).toEqual([]);
    expect((await admin.client.from("notifications").select("id").eq("kind", "inedita_review")).data).toEqual([]);
  });

  it("rejected: stays with its creator only, marked, out of search and ranking", async () => {
    const rejected = await admin.client.rpc("review_ineditas", { question_ids: [rejectedId], approve: false });
    expect(rejected.data).toBe(1);
    expect(await visibleTo(other, rejectedId)).toEqual([]);
    expect((await other.client.rpc("question_answer_key", { question_ids: [rejectedId] })).data).toEqual([]);
    const own = await creator.client.from("questions").select("review_status").eq("id", rejectedId).single();
    expect(own.data?.review_status).toBe("rejected");
    const notice = await creator.client.from("notifications").select("title, href").eq("kind", "inedita_review").eq("href", `/questoes/${rejectedId}`);
    expect(notice.data).toEqual([{ title: "Sua inédita foi recusada", href: `/questoes/${rejectedId}` }]);
    // The creator's answer and key stay; the bank search leaves it out, and so does the ranking.
    expect((await creator.client.rpc("question_answer_key", { question_ids: [rejectedId] })).data).toHaveLength(1);
    expect(await searchBy(creator)).toEqual([approvedId]);
    expect(await myRanking(creator)).toMatchObject({ answered: 1, correct: 1 });
    expect((await creator.client.from("forum_posts").insert({ question_id: rejectedId, body: "Dúvida" })).error).not.toBeNull();
  });

  it("a batch approval sends one notice with the count, pointing at the bank's inéditas", async () => {
    const ids = [(await insertInedita("Julgue: lote um.")).id, (await insertInedita("Julgue: lote dois."))!.id];
    expect((await admin.client.rpc("review_ineditas", { question_ids: ids, approve: true })).data).toBe(2);
    const notice = await creator.client.from("notifications").select("title, href").eq("kind", "inedita_review").eq("href", "/questoes?origem=ai");
    expect(notice.data).toEqual([{ title: "2 inéditas suas foram aprovadas", href: "/questoes?origem=ai" }]);
    await adminClient().from("questions").delete().in("id", ids);
  });
});

describe("revisiting a rejection", () => {
  const notices = async (id: string) =>
    ((await creator.client.from("notifications").select("title").eq("kind", "inedita_review").eq("href", `/questoes/${id}`).order("created_at")).data ?? []).map(
      (n) => n.title,
    );
  const reviewOf = async (id: string) =>
    (await adminClient().from("questions").select("review_status, reviewed_by, reviewed_at").eq("id", id).single()).data!;

  it("only an admin moves a review, and only along the allowed steps", async () => {
    for (const user of [creator, other]) {
      const moved = await user.client.rpc("set_inedita_review", { question_ids: [rejectedId], from_status: "rejected", to_status: "approved" });
      expect(moved.error?.code).toBe("42501");
    }
    for (const [from, to] of [["approved", "rejected"], ["approved", "pending"], ["pending", "pending"], ["rejected", "rejected"]]) {
      const moved = await admin.client.rpc("set_inedita_review", { question_ids: [approvedId], from_status: from, to_status: to });
      expect(moved.error?.code).toBe("22023");
    }
    // The state the admin saw must still hold: the approved one is not "rejected", so nothing changes.
    expect((await admin.client.rpc("set_inedita_review", { question_ids: [approvedId], from_status: "rejected", to_status: "pending" })).data).toBe(0);
    expect((await reviewOf(approvedId)).review_status).toBe("approved");
  });

  it("back to the queue: still only with its creator, who is told; the trail records who sent it back", async () => {
    const before = (await reviewOf(rejectedId)).reviewed_at;
    const moved = await admin.client.rpc("set_inedita_review", { question_ids: [rejectedId], from_status: "rejected", to_status: "pending" });
    expect(moved.data).toBe(1);
    const row = await reviewOf(rejectedId);
    expect(row).toMatchObject({ review_status: "pending", reviewed_by: admin.id });
    expect(new Date(row.reviewed_at!).getTime()).toBeGreaterThanOrEqual(new Date(before!).getTime());
    expect(await visibleTo(other, rejectedId)).toEqual([]);
    expect(await searchBy(creator)).toEqual([approvedId, rejectedId].sort());
    expect(await notices(rejectedId)).toEqual(["Sua inédita foi recusada", "Sua inédita voltou para a revisão"]);
  });

  it("a second rejection of the same inédita is notified too", async () => {
    expect((await admin.client.rpc("review_ineditas", { question_ids: [rejectedId], approve: false })).data).toBe(1);
    expect(await notices(rejectedId)).toEqual(["Sua inédita foi recusada", "Sua inédita voltou para a revisão", "Sua inédita foi recusada"]);
  });

  it("approved after a rejection: everyone sees it, it counts, and its creator is told", async () => {
    const moved = await admin.client.rpc("set_inedita_review", { question_ids: [rejectedId], from_status: "rejected", to_status: "approved" });
    expect(moved.data).toBe(1);
    expect(await reviewOf(rejectedId)).toMatchObject({ review_status: "approved", reviewed_by: admin.id });
    expect(await visibleTo(other, rejectedId)).toHaveLength(1);
    expect(await searchBy(other)).toEqual([approvedId, rejectedId].sort());
    expect(await myRanking(creator)).toMatchObject({ answered: 2, correct: 2 });
    expect((await notices(rejectedId)).at(-1)).toBe("Sua inédita foi aprovada");
  });
});
