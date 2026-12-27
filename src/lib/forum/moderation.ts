import "server-only";

import { createClient } from "@/lib/supabase/server";
import { sourceLine } from "@/lib/questions/model";
import { displayNames, POST_SELECT, type PostRow } from "./queries";

// Admin-only reads: the pages call notFound() for anyone else, and RLS (is_admin()) only returns these rows to admins.

export type ReportedPost = {
  post: PostRow;
  authorName: string;
  authorBlocked: boolean;
  reasons: { reason: string; createdAt: string }[];
};

export async function openForumReports(): Promise<ReportedPost[]> {
  const supabase = await createClient();
  const { data: reports, error } = await supabase
    .from("forum_reports")
    .select("post_id, reason, created_at")
    .is("resolved_at", null)
    .order("created_at")
    .limit(500);
  if (error) throw error;
  const byPost = new Map<string, { reason: string; createdAt: string }[]>();
  for (const report of reports ?? []) {
    const list = byPost.get(report.post_id) ?? [];
    list.push({ reason: report.reason, createdAt: report.created_at });
    byPost.set(report.post_id, list);
  }
  if (!byPost.size) return [];
  const { data: posts, error: postsError } = await supabase.from("forum_posts").select(POST_SELECT).in("id", [...byPost.keys()]);
  if (postsError) throw postsError;
  const rows = posts as PostRow[];
  const [names, blocked] = await Promise.all([displayNames(supabase, rows.map((row) => row.author_id)), blockedIds()]);
  return rows
    .map((post) => ({
      post,
      authorName: post.author_id ? (names.get(post.author_id) ?? "Estudante") : "Conta excluída",
      authorBlocked: !!post.author_id && blocked.has(post.author_id),
      reasons: byPost.get(post.id) ?? [],
    }))
    .sort((a, b) => b.reasons.length - a.reasons.length || a.reasons[0].createdAt.localeCompare(b.reasons[0].createdAt));
}

async function blockedIds(): Promise<Set<string>> {
  const supabase = await createClient();
  const { data } = await supabase.from("forum_blocks").select("user_id");
  return new Set((data ?? []).map((row) => row.user_id));
}

export async function hiddenPosts(): Promise<{ post: PostRow; authorName: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("forum_posts")
    .select(POST_SELECT)
    .eq("status", "hidden")
    .order("updated_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const rows = data as PostRow[];
  const names = await displayNames(supabase, rows.map((row) => row.author_id));
  return rows.map((post) => ({ post, authorName: post.author_id ? (names.get(post.author_id) ?? "Estudante") : "Conta excluída" }));
}

export type Block = { userId: string; name: string; reason: string; createdAt: string };

export async function forumBlocks(): Promise<Block[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("forum_blocks").select("user_id, reason, created_at").order("created_at", { ascending: false });
  if (error) throw error;
  const names = await displayNames(supabase, (data ?? []).map((row) => row.user_id));
  return (data ?? []).map((row) => ({ userId: row.user_id, name: names.get(row.user_id) ?? "Conta sem nome", reason: row.reason, createdAt: row.created_at }));
}

export type ReportedQuestion = {
  id: string;
  label: string;
  statement: string;
  hidden: boolean;
  shared: boolean;
  reasons: { reason: string; createdAt: string }[];
};

export async function openQuestionReports(): Promise<ReportedQuestion[]> {
  const supabase = await createClient();
  const { data: reports, error } = await supabase
    .from("question_reports")
    .select("question_id, reason, created_at")
    .is("resolved_at", null)
    .order("created_at")
    .limit(500);
  if (error) throw error;
  const byQuestion = new Map<string, { reason: string; createdAt: string }[]>();
  for (const report of reports ?? []) {
    const list = byQuestion.get(report.question_id) ?? [];
    list.push({ reason: report.reason, createdAt: report.created_at });
    byQuestion.set(report.question_id, list);
  }
  if (!byQuestion.size) return [];
  // List the columns: `answer` is not selectable through the API.
  const { data: questions, error: questionsError } = await supabase
    .from("questions")
    .select("id, number, origin, owner_id, statement, hidden, exam:prior_exams ( year, organization, role, banca:bancas ( name ) )")
    .in("id", [...byQuestion.keys()]);
  if (questionsError) throw questionsError;
  type Row = {
    id: string;
    number: number | null;
    origin: string;
    owner_id: string | null;
    statement: string;
    hidden: boolean;
    exam: { year: number; organization: string; role: string; banca: { name: string } | null } | null;
  };
  return (questions as unknown as Row[])
    .map((q) => ({
      id: q.id,
      label: q.exam
        ? sourceLine({ banca: q.exam.banca?.name, year: q.exam.year, organization: q.exam.organization, role: q.exam.role, number: q.number })
        : q.origin === "ai"
          ? "Questão inédita"
          : q.origin === "community"
            ? "Questão da comunidade"
            : "Questão cadastrada à mão",
      statement: q.statement,
      hidden: q.hidden,
      shared: q.owner_id === null,
      reasons: byQuestion.get(q.id) ?? [],
    }))
    .sort((a, b) => b.reasons.length - a.reasons.length || a.reasons[0].createdAt.localeCompare(b.reasons[0].createdAt));
}

export async function moderationCounts(): Promise<{ forum: number; questions: number }> {
  const supabase = await createClient();
  const [forum, questions] = await Promise.all([
    supabase.from("forum_reports").select("post_id").is("resolved_at", null).limit(1000),
    supabase.from("question_reports").select("question_id").is("resolved_at", null).limit(1000),
  ]);
  return {
    forum: new Set((forum.data ?? []).map((row) => row.post_id)).size,
    questions: new Set((questions.data ?? []).map((row) => row.question_id)).size,
  };
}
