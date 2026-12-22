import "server-only";

import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { buildThreads, type ForumPost, type ForumThread } from "./model";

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

const MAX_POSTS = 500;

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

export async function questionForum(questionId: string): Promise<ForumThread[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("forum_posts")
    .select(POST_SELECT)
    .eq("question_id", questionId)
    .order("created_at", { ascending: false })
    .limit(MAX_POSTS);
  if (error) throw error;
  return buildThreads(await hydrate(supabase, data as PostRow[]));
}

export type Topic = { post: ForumPost; lastActivity: string };

/** Topics of a catalog concurso with their last activity (latest reply or the topic itself). */
export async function examTopics(examId: string): Promise<Topic[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("forum_posts")
    .select(POST_SELECT)
    .eq("exam_id", examId)
    .is("parent_id", null)
    .order("created_at", { ascending: false })
    .limit(MAX_POSTS);
  if (error) throw error;
  const rows = (data as PostRow[]).filter((row) => !row.deleted_at || row.reply_count > 0);
  const posts = await hydrate(supabase, rows, { votes: false });
  const last = new Map<string, string>();
  const ids = posts.map((p) => p.id);
  for (let i = 0; i < ids.length; i += 100) {
    const { data: replies } = await supabase
      .from("forum_posts")
      .select("parent_id, created_at")
      .in("parent_id", ids.slice(i, i + 100))
      .order("created_at", { ascending: false })
      .limit(1000);
    for (const reply of replies ?? []) {
      if (reply.parent_id && !last.has(reply.parent_id)) last.set(reply.parent_id, reply.created_at);
    }
  }
  return posts.map((post) => ({ post, lastActivity: last.get(post.id) ?? post.createdAt }));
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
