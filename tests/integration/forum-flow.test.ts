import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { doubtPostBody, forumErrorMessage, postHref, RATE_LIMITED_MESSAGE } from "@/lib/forum/model";
import { adminClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Stage 8, the server side of the forum pages: publishing a saved doubt (the same reads and writes as
// publishDoubt in src/app/(app)/forum/actions.ts), the reply notice pointing at the question forum's route,
// the minute limit reaching the page as a readable message, and author names without e-mails.

let a: TestUser;
let b: TestUser;
let shared: string;
let privateQuestion: string;

beforeAll(async () => {
  a = await createTestUser("forumflow-a");
  b = await createTestUser("forumflow-b");
  const q = await adminClient()
    .from("questions")
    .insert({ origin: "ai", owner_id: null, review_status: "approved", format: "true_false", statement: "Questão do banco para o fórum (teste)", options: [], answer: "C" })
    .select("id")
    .single();
  if (q.error) throw q.error;
  shared = q.data.id;
  const own = await a.client
    .from("questions")
    .insert({ origin: "manual", owner_id: a.id, format: "true_false", statement: "Questão privada de A", options: [], answer: "E" })
    .select("id")
    .single();
  if (own.error) throw own.error;
  privateQuestion = own.data.id;
});

afterAll(async () => {
  const admin = adminClient();
  if (shared) {
    await admin.from("forum_posts").delete().eq("question_id", shared);
    await admin.from("questions").delete().eq("id", shared);
  }
  await deleteTestUser(a);
  await deleteTestUser(b);
});

async function loadDoubt(user: TestUser, id: string) {
  const { data } = await user.client.from("saved_doubts").select("question_id, question, answer, q:questions ( owner_id )").eq("id", id).single();
  return data as unknown as { question_id: string; question: string; answer: string; q: { owner_id: string | null } | null };
}

describe("forum flow", () => {
  it("publishes a saved doubt with the AI mark and notifies with the question forum's route", async () => {
    const saved = await a.client
      .from("saved_doubts")
      .insert({ question_id: shared, question: "Por que é certo?", answer: "Porque a lei diz." })
      .select("id")
      .single();
    expect(saved.error).toBeNull();
    const doubt = await loadDoubt(a, saved.data!.id);
    expect(doubt.q?.owner_id).toBeNull();

    // As publishDoubt: the post with the person's session, then the mark by the server (service role).
    const root = await a.client.from("forum_posts").insert({ question_id: doubt.question_id, body: doubtPostBody(doubt) }).select("id").single();
    expect(root.error).toBeNull();
    const marked = await adminClient().from("forum_posts").update({ ai_answer: true }).eq("id", root.data!.id).eq("author_id", a.id);
    expect(marked.error).toBeNull();
    const published = await a.client.from("forum_posts").select("ai_answer, body, edited_at").eq("id", root.data!.id).single();
    expect(published.data).toEqual({
      ai_answer: true,
      body: "**Minha dúvida:** Por que é certo?\n\n**Resposta da IA:**\n\nPorque a lei diz.",
      edited_at: null,
    });

    const reply = await b.client.from("forum_posts").insert({ parent_id: root.data!.id, body: "Concordo." }).select("id, parent_id, question_id").single();
    expect(reply.error).toBeNull();
    const notice = await a.client.from("notifications").select("href").eq("kind", "forum_reply").single();
    expect(notice.data?.href).toBe(postHref({ id: reply.data!.id, parentId: reply.data!.parent_id, questionId: reply.data!.question_id }));
  });

  it("keeps a doubt about a private question out of the forum", async () => {
    const saved = await a.client.from("saved_doubts").insert({ question_id: privateQuestion, question: "E esta?", answer: "Resposta." }).select("id").single();
    expect(saved.error).toBeNull();
    const doubt = await loadDoubt(a, saved.data!.id);
    expect(doubt.q?.owner_id).toBe(a.id);
    const post = await a.client.from("forum_posts").insert({ question_id: privateQuestion, body: doubtPostBody(doubt) });
    expect(post.error).not.toBeNull();
  });

  it("does not let a post set the AI mark by itself, on insert or update", async () => {
    const forged = await b.client.from("forum_posts").insert({ question_id: shared, body: "Texto meu como se fosse da IA.", ai_answer: true });
    expect(forged.error?.code).toBe("42501");
    const own = await b.client.from("forum_posts").insert({ question_id: shared, body: "Publicação comum." }).select("id").single();
    expect(own.error).toBeNull();
    const update = await b.client.from("forum_posts").update({ ai_answer: true } as never).eq("id", own.data!.id);
    expect(update.error).not.toBeNull();
    expect((await b.client.from("forum_posts").select("ai_answer").eq("id", own.data!.id).single()).data?.ai_answer).toBe(false);
  });

  it("shows the minute limit as a message people understand", async () => {
    let last = null;
    for (let i = 0; i < 6 && !last; i++) {
      const { error } = await b.client.from("forum_posts").insert({ question_id: shared, body: `publicação ${i}` });
      last = error;
    }
    expect(last).not.toBeNull();
    expect(last!.hint).toBe("rate_limited");
    expect(forumErrorMessage(last)).toBe(RATE_LIMITED_MESSAGE);
  });

  it("names authors by display name, never by e-mail", async () => {
    const { data } = await b.client.rpc("display_names", { user_ids: [a.id] });
    expect(data).toEqual([{ id: a.id, display_name: "Teste FORUMFLOW-A" }]);
    expect(JSON.stringify(data)).not.toContain("@");
  });
});
