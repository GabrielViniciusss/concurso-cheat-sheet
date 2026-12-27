import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// forum_thread_page: one page of discussions of a question or concurso forum, already in the page's order (pinned,
// then useful or latest activity), with the total. Posts are written with the service role (fixed dates, no minute
// limit); reads run as each person, so RLS applies.

let a: TestUser;
let b: TestUser;
let questionId: string;
let examId: string;
let roleA: string;
let roleB: string;
const ids: Record<string, string> = {};

const at = (minutes: number) => new Date(Date.UTC(2026, 0, 1, 12, minutes)).toISOString();

async function post(key: string, fields: Record<string, unknown>) {
  const { data, error } = await adminClient()
    .from("forum_posts")
    .insert({ author_id: a.id, body: `Publicação ${key}`, ...fields } as never)
    .select("id")
    .single();
  if (error) throw error;
  ids[key] = (data as { id: string }).id;
}

const page = async (user: TestUser, args: { question?: string; exam?: string; role?: string; sort?: string; size?: number; offset?: number }) => {
  const { data, error } = await user.client.rpc("forum_thread_page", {
    target_question: (args.question ?? null) as string,
    target_exam: (args.exam ?? null) as string,
    role_filter: (args.role ?? null) as string,
    sort: args.sort ?? "recent",
    page_size: args.size ?? 50,
    page_offset: args.offset ?? 0,
  });
  if (error) throw error;
  const name = new Map(Object.entries(ids).map(([k, v]) => [v, k]));
  return { keys: (data ?? []).map((r) => name.get(r.id)), total: Number(data?.[0]?.total ?? 0) };
};

beforeAll(async () => {
  a = await createTestUser("fpage-a");
  b = await createTestUser("fpage-b");
  const q = await adminClient()
    .from("questions")
    .insert({ origin: "ai", owner_id: null, review_status: "approved", format: "true_false", statement: "Questão para paginar o fórum (teste)", options: [], answer: "C" })
    .select("id")
    .single();
  if (q.error) throw q.error;
  questionId = q.data.id;
  const exam = await adminClient().from("exams").insert({ title: "Fórum paginado", is_public: true }).select("id").single();
  if (exam.error) throw exam.error;
  examId = exam.data.id;
  const roles = await adminClient().from("exam_roles").insert([{ exam_id: examId, name: "Cargo A", position: 0 }, { exam_id: examId, name: "Cargo B", position: 1 }]).select("id, name");
  if (roles.error) throw roles.error;
  roleA = roles.data.find((r) => r.name === "Cargo A")!.id;
  roleB = roles.data.find((r) => r.name === "Cargo B")!.id;

  await post("old", { question_id: questionId, created_at: at(1) });
  await post("pinned", { question_id: questionId, created_at: at(2), pinned: true });
  await post("useful", { question_id: questionId, created_at: at(3), useful_count: 5 });
  await post("deleted", { question_id: questionId, created_at: at(4), deleted_at: at(5), body: "" });
  await post("deletedWithReply", { question_id: questionId, created_at: at(6) });
  await post("hidden", { question_id: questionId, created_at: at(8), status: "hidden", author_id: b.id });
  await post("new", { question_id: questionId, created_at: at(9) });
  // A late reply makes "old" the latest activity.
  await post("replyOld", { parent_id: ids.old, question_id: questionId, created_at: at(20) });
  await post("replyDeleted", { parent_id: ids.deletedWithReply, question_id: questionId, created_at: at(10) });
  // Deleted by its author after someone replied: it stays while the reply does.
  const removed = await adminClient().from("forum_posts").update({ deleted_at: at(11) }).eq("id", ids.deletedWithReply);
  if (removed.error) throw removed.error;

  await post("general", { exam_id: examId, title: "Tópico geral", created_at: at(1) });
  await post("ofA", { exam_id: examId, title: "Tópico do cargo A", role_id: roleA, created_at: at(2) });
  await post("ofB", { exam_id: examId, title: "Tópico do cargo B", role_id: roleB, created_at: at(3) });
});

afterAll(async () => {
  if (questionId) {
    await adminClient().from("forum_posts").delete().eq("question_id", questionId);
    await adminClient().from("questions").delete().eq("id", questionId);
  }
  if (examId) await adminClient().from("exams").delete().eq("id", examId);
  await deleteTestUser(a);
  await deleteTestUser(b);
});

describe("forum_thread_page", () => {
  it("sorts by latest activity with the pinned first, and drops a deleted discussion without live replies", async () => {
    expect(await page(a, { question: questionId })).toEqual({ keys: ["pinned", "old", "deletedWithReply", "new", "useful"], total: 5 });
  });

  it("sorts by usefulness, ties by latest activity", async () => {
    expect((await page(a, { question: questionId, sort: "useful" })).keys).toEqual(["pinned", "useful", "old", "deletedWithReply", "new"]);
  });

  it("pages with the total of every page", async () => {
    expect(await page(a, { question: questionId, size: 2 })).toEqual({ keys: ["pinned", "old"], total: 5 });
    expect(await page(a, { question: questionId, size: 2, offset: 4 })).toEqual({ keys: ["useful"], total: 5 });
  });

  it("shows a hidden discussion only to its author (RLS)", async () => {
    expect((await page(b, { question: questionId })).keys).toContain("hidden");
    expect((await page(a, { question: questionId })).keys).not.toContain("hidden");
  });

  it("filters a concurso forum by cargo, keeping the general topics", async () => {
    expect((await page(a, { exam: examId })).keys).toEqual(["ofB", "ofA", "general"]);
    expect(await page(a, { exam: examId, role: roleA })).toEqual({ keys: ["ofA", "general"], total: 2 });
  });

  it("needs exactly one target", async () => {
    expect(await page(a, {})).toEqual({ keys: [], total: 0 });
    expect(await page(a, { question: questionId, exam: examId })).toEqual({ keys: [], total: 0 });
  });
});
