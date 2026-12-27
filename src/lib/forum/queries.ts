import "server-only";

import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { buildThreads, FORUM_PAGE_SIZE, inIdOrder, withFocus, type ForumPost, type ForumSort, type ForumThread } from "./model";

// Hidden posts come back only to their author and to admins (RLS); everyone else never receives them.
export const POST_SELECT =
  "id, author_id, question_id, exam_id, parent_id, role_id, title, body, ai_answer, status, pinned, useful_count, reply_count, edited_at, deleted_at, created_at";

export type PostRow = {
  id: string;
  author_id: string | null;
  question_id: string | null;
  exam_id: string | null;
  parent_id: string | null;
  role_id: string | null;
  title: string | null;
  body: string;
  ai_answer: boolean;
  status: string;
  pinned: boolean;
  useful_count: number;
  reply_count: number;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
};

/** Replies of a topic page, and of up to 100 discussions of a question forum loaded together. */
const MAX_POSTS = 500;
const MAX_REPLIES_PER_CHUNK = 5000;

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Display names only (never e-mails), through the display_names RPC. */
export async function displayNames(supabase: Supabase, ids: (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => !!id))];
  if (!unique.length) return new Map();
  const { data } = await supabase.rpc("display_names", { user_ids: unique });
  return new Map((data ?? []).map((row) => [row.id, row.display_name]));
}

async function myVotes(supabase: Supabase, postIds: string[]): Promise<Set<string>> {
  const voted = new Set<string>();
  for (let i = 0; i < postIds.length; i += 100) {
    const { data } = await supabase.from("forum_votes").select("post_id").in("post_id", postIds.slice(i, i + 100));
    for (const row of data ?? []) voted.add(row.post_id);
  }
  return voted;
}

async function hydrate(supabase: Supabase, rows: PostRow[], options: { votes?: boolean } = {}): Promise<ForumPost[]> {
  const user = await requireUser();
  const [names, votes] = await Promise.all([
    displayNames(supabase, rows.map((row) => row.author_id)),
    options.votes === false ? Promise.resolve(new Set<string>()) : myVotes(supabase, rows.map((row) => row.id)),
  ]);
  return rows.map((row) => ({
    id: row.id,
    authorId: row.author_id,
    authorName: row.author_id ? (names.get(row.author_id) ?? "Estudante") : "Conta excluída",
    mine: !!row.author_id && row.author_id === user.id,
    questionId: row.question_id,
    examId: row.exam_id,
    parentId: row.parent_id,
    roleId: row.role_id,
    title: row.title,
    body: row.body,
    aiAnswer: row.ai_answer,
    hidden: row.status === "hidden",
    pinned: row.pinned,
    usefulCount: row.useful_count,
    replyCount: row.reply_count,
    edited: !!row.edited_at,
    deleted: !!row.deleted_at,
    createdAt: row.created_at,
    createdLabel: formatDateTime(row.created_at, user.timezone),
    votedByMe: votes.has(row.id),
  }));
}

/** Whether the person already wrote in this question's forum (a reply notice must open it, answered or not). */
export async function postedInQuestionForum(questionId: string, userId: string): Promise<boolean> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("forum_posts")
    .select("id", { count: "exact", head: true })
    .eq("question_id", questionId)
    .eq("author_id", userId);
  return (count ?? 0) > 0;
}

/** Discussions of a question still standing (root posts not deleted). */
export async function questionForumCount(questionId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("forum_posts")
    .select("id", { count: "exact", head: true })
    .eq("question_id", questionId)
    .is("parent_id", null)
    .is("deleted_at", null);
  return count ?? 0;
}

export type ForumPageRequest = { sort: ForumSort; pages: number };

/**
 * The first `pages` pages of discussions of a question or concurso, in the page's order (forum_thread_page: pinned,
 * then useful or latest activity), with the total across all pages.
 */
async function threadPage(
  supabase: Supabase,
  target: { question: string } | { exam: string; role: string | null },
  request: ForumPageRequest,
) {
  const { data, error } = await supabase.rpc("forum_thread_page", {
    // The generated types mark both targets as required strings; the function takes exactly one of them.
    target_question: ("question" in target ? target.question : null) as string,
    target_exam: ("exam" in target ? target.exam : null) as string,
    role_filter: ("exam" in target ? target.role : null) as string,
    sort: request.sort,
    page_size: request.pages * FORUM_PAGE_SIZE,
    page_offset: 0,
  });
  if (error) throw error;
  const rows = data ?? [];
  return { ids: rows.map((r) => r.id), total: Number(rows[0]?.total ?? 0), lastActivity: new Map(rows.map((r) => [r.id, r.last_activity])) };
}

/** The discussion a post belongs to, when it is in this question's forum (a link to an older post). */
async function rootInQuestionForum(supabase: Supabase, questionId: string, postId: string | null) {
  if (!postId) return null;
  const { data } = await supabase.from("forum_posts").select("id, parent_id, question_id").eq("id", postId).maybeSingle();
  return data && data.question_id === questionId ? (data.parent_id ?? data.id) : null;
}

/**
 * A page of a question's forum: discussions with their replies (oldest first). `focusPostId` (a post linked from a
 * notice or elsewhere) adds its discussion when it is not among the loaded ones.
 */
export async function questionForum(
  questionId: string,
  request: ForumPageRequest,
  focusPostId: string | null = null,
): Promise<{ threads: ForumThread[]; total: number }> {
  const supabase = await createClient();
  const [page, focus] = await Promise.all([
    threadPage(supabase, { question: questionId }, request),
    rootInQuestionForum(supabase, questionId, focusPostId),
  ]);
  const ids = withFocus(page.ids, focus);
  if (!ids.length) return { threads: [], total: page.total };
  const rows: PostRow[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const [roots, replies] = await Promise.all([
      supabase.from("forum_posts").select(POST_SELECT).in("id", chunk),
      supabase.from("forum_posts").select(POST_SELECT).in("parent_id", chunk).order("created_at").limit(MAX_REPLIES_PER_CHUNK),
    ]);
    if (roots.error) throw roots.error;
    if (replies.error) throw replies.error;
    rows.push(...(roots.data as PostRow[]), ...(replies.data as PostRow[]));
  }
  const threads = buildThreads(await hydrate(supabase, rows));
  return { threads: inIdOrder(threads, ids, (t) => t.root.id), total: page.total };
}

export type Topic = { post: ForumPost; lastActivity: string };

/** A page of a catalog concurso's topics (of a cargo, plus the general ones), with their last activity. */
export async function examTopics(examId: string, role: string | null, request: ForumPageRequest): Promise<{ topics: Topic[]; total: number }> {
  const supabase = await createClient();
  const page = await threadPage(supabase, { exam: examId, role }, request);
  if (!page.ids.length) return { topics: [], total: page.total };
  const rows: PostRow[] = [];
  for (let i = 0; i < page.ids.length; i += 100) {
    const { data, error } = await supabase.from("forum_posts").select(POST_SELECT).in("id", page.ids.slice(i, i + 100));
    if (error) throw error;
    rows.push(...(data as PostRow[]));
  }
  const posts = inIdOrder(await hydrate(supabase, rows, { votes: false }), page.ids, (p) => p.id);
  return { topics: posts.map((post) => ({ post, lastActivity: page.lastActivity.get(post.id) ?? post.createdAt })), total: page.total };
}

/** Whether a catalog concurso has any topic at all (to tell "no topic yet" from "none for this cargo"). */
export async function examHasTopics(examId: string): Promise<boolean> {
  const supabase = await createClient();
  const { count } = await supabase.from("forum_posts").select("id", { count: "exact", head: true }).eq("exam_id", examId).is("parent_id", null);
  return (count ?? 0) > 0;
}

export type TopicPage = {
  thread: ForumThread;
  exam: { id: string; title: string } | null;
  roleName: string | null;
  /** The person's concurso for this exam, for the back link. */
  userExamId: string | null;
};

/** A post by id: the topic with its replies, or where to find it (`redirect`) when it lives elsewhere. */
export async function topicPage(postId: string): Promise<TopicPage | { redirect: string } | null> {
  const supabase = await createClient();
  const { data: row } = await supabase.from("forum_posts").select(POST_SELECT).eq("id", postId).maybeSingle();
  if (!row) return null;
  const post = row as PostRow;
  if (post.question_id) return { redirect: `/questoes/${post.question_id}/forum#p-${post.id}` };
  if (post.parent_id) return { redirect: `/forum/${post.parent_id}#p-${post.id}` };

  const [replies, exam, role, userExam] = await Promise.all([
    supabase.from("forum_posts").select(POST_SELECT).eq("parent_id", post.id).order("created_at").limit(MAX_POSTS),
    supabase.from("exams").select("id, title").eq("id", post.exam_id!).maybeSingle(),
    post.role_id ? supabase.from("exam_roles").select("name").eq("id", post.role_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("user_exams").select("id").eq("exam_id", post.exam_id!).limit(1).maybeSingle(),
  ]);
  if (replies.error) throw replies.error;
  const posts = await hydrate(supabase, [post, ...(replies.data as PostRow[])]);
  const [thread] = buildThreads(posts);
  if (!thread) return null;
  return { thread, exam: exam.data, roleName: role.data?.name ?? null, userExamId: userExam.data?.id ?? null };
}
