import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anonClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Saved doubts ("Tirar dúvida com a IA"): private to whoever saved them, only about questions they can read.

let a: TestUser;
let b: TestUser;
let questionA: string;
let doubtA: string;

beforeAll(async () => {
  a = await createTestUser("doubt-a");
  b = await createTestUser("doubt-b");
  const own = await a.client
    .from("questions")
    .insert({ origin: "manual", owner_id: a.id, format: "true_false", statement: "Questão privada de A", options: [], answer: "C" })
    .select("id")
    .single();
  if (own.error) throw own.error;
  questionA = own.data.id;
});

afterAll(async () => {
  await deleteTestUser(a);
  await deleteTestUser(b);
});

describe("saved doubts", () => {
  it("are saved by their owner about a question they can read", async () => {
    const saved = await a.client
      .from("saved_doubts")
      .insert({ question_id: questionA, question: "Por que está certo?", answer: "Porque sim." })
      .select("id, user_id")
      .single();
    expect(saved.error).toBeNull();
    expect(saved.data?.user_id).toBe(a.id);
    doubtA = saved.data!.id;
  });

  it("are invisible to everyone else", async () => {
    expect((await b.client.from("saved_doubts").select("id")).data).toEqual([]);
    expect((await anonClient().from("saved_doubts").select("id")).data ?? []).toEqual([]);
    expect((await a.client.from("saved_doubts").select("id")).data).toEqual([{ id: doubtA }]);
  });

  it("cannot be deleted or changed by someone else", async () => {
    const removed = await b.client.from("saved_doubts").delete().eq("id", doubtA).select();
    expect(removed.data ?? []).toEqual([]);
    const changed = await b.client.from("saved_doubts").update({ answer: "Outra" }).eq("id", doubtA).select();
    expect(changed.error ?? changed.data).not.toEqual([{ answer: "Outra" }]);
    // Not even the owner rewrites an AI answer: only insert and delete are granted.
    const own = await a.client.from("saved_doubts").update({ answer: "Outra" }).eq("id", doubtA).select();
    expect(own.error).not.toBeNull();
    expect((await a.client.from("saved_doubts").select("answer").eq("id", doubtA).single()).data?.answer).toBe("Porque sim.");
  });

  it("cannot hang from a question the person cannot read, nor be saved for someone else", async () => {
    const other = await b.client.from("saved_doubts").insert({ question_id: questionA, question: "?", answer: "!" });
    expect(other.error).not.toBeNull();
    const forged = await b.client.from("saved_doubts").insert({ user_id: a.id, question_id: questionA, question: "?", answer: "!" });
    expect(forged.error).not.toBeNull();
  });

  it("filter the bank by 'com dúvida salva' for their owner only", async () => {
    const mine = await a.client.rpc("search_questions", { f: { situation: "doubt" } });
    expect(mine.error).toBeNull();
    expect((mine.data ?? []).map((r) => r.id)).toEqual([questionA]);
    const theirs = await b.client.rpc("search_questions", { f: { situation: "doubt" } });
    expect(theirs.data).toEqual([]);
  });

  it("come with the question they hang from (Minhas dúvidas)", async () => {
    const list = await a.client
      .from("saved_doubts")
      .select("id, target:questions ( id, number, origin, statement, subject:subjects ( id, name ), exam:prior_exams ( year ) )");
    expect(list.error).toBeNull();
    expect(list.data).toEqual([expect.objectContaining({ id: doubtA, target: expect.objectContaining({ id: questionA, origin: "manual" }) })]);
    // The card reads the style banca of inéditas through its own foreign key.
    const card = await a.client.from("questions").select("id, ai_basis, flags, style:bancas!questions_banca_id_fkey ( id, name )").eq("id", questionA).single();
    expect(card.error).toBeNull();
    expect(card.data).toEqual({ id: questionA, ai_basis: null, flags: [], style: null });
  });

  it("are deleted by their owner", async () => {
    const removed = await a.client.from("saved_doubts").delete().eq("id", doubtA).select("id");
    expect(removed.data).toEqual([{ id: doubtA }]);
  });
});
