import "server-only";

import { displayNames } from "@/lib/forum/queries";
import { createClient } from "@/lib/supabase/server";
import { comparableText } from "./inedita-prompts";
import { optionsOf, type Option, type QuestionFormat } from "./model";
import { findLookalikes } from "./similarity";

// Admin-only reads for the inéditas review queue (decision 0014): the page calls notFound() for anyone else, and RLS
// only returns other people's pending inéditas, and question_answer_key their answers, to admins.

const QUEUE_LIMIT = 100;
const APPROVED_COMPARE_LIMIT = 3000;

export type PendingInedita = {
  id: string;
  format: QuestionFormat;
  statement: string;
  options: Option[];
  answer: string | null;
  explanation: string | null;
  aiBasis: string | null;
  difficulty: number | null;
  banca: string | null;
  subject: string | null;
  topic: string | null;
  creatorName: string;
  createdAt: string;
  /** Last review action (rejection, or sending back to the queue). */
  reviewedAt: string | null;
  /** Pending queue only: another inédita of the same matéria, in the queue or approved, that is too similar. */
  lookalike: { id: string; approved: boolean } | null;
};

/**
 * Inéditas in a review state, with the official answer and explanation: the pending queue oldest first, the
 * rejected ones most recently rejected first.
 */
export async function ineditasForReview(status: "pending" | "rejected"): Promise<PendingInedita[]> {
  const supabase = await createClient();
  // List the columns: `answer` is not selectable through the API; it comes from question_answer_key.
  const { data, error } = await supabase
    .from("questions")
    .select(
      `id, format, statement, options, ai_basis, difficulty, created_by, created_at, reviewed_at, subject_id,
       banca:bancas!questions_banca_id_fkey ( name ), subject:subjects ( name ), topic:subject_topics ( name )`,
    )
    .eq("origin", "ai")
    .eq("review_status", status)
    .order(status === "pending" ? "created_at" : "reviewed_at", { ascending: status === "pending" })
    .limit(QUEUE_LIMIT);
  if (error) throw error;
  const rows = data ?? [];
  if (!rows.length) return [];
  const [keys, names, lookalikes] = await Promise.all([
    supabase.rpc("question_answer_key", { question_ids: rows.map((r) => r.id) }),
    displayNames(supabase, rows.map((r) => r.created_by)),
    status === "pending" ? queueLookalikes(rows) : Promise.resolve(new Map<string, string>()),
  ]);
  if (keys.error) throw keys.error;
  const queued = new Set(rows.map((r) => r.id));
  const keyOf = new Map((keys.data ?? []).map((k) => [k.question_id, k]));
  return rows.map((r) => ({
    id: r.id,
    format: r.format,
    statement: r.statement,
    options: optionsOf(r.format, r.options),
    answer: keyOf.get(r.id)?.answer ?? null,
    explanation: keyOf.get(r.id)?.explanation ?? null,
    aiBasis: r.ai_basis,
    difficulty: r.difficulty,
    banca: r.banca?.name ?? null,
    subject: r.subject?.name ?? null,
    topic: r.topic?.name ?? null,
    creatorName: r.created_by ? (names.get(r.created_by) ?? "Estudante") : "Conta excluída",
    createdAt: r.created_at,
    reviewedAt: r.reviewed_at,
    lookalike: lookalikes.has(r.id) ? { id: lookalikes.get(r.id)!, approved: !queued.has(lookalikes.get(r.id)!) } : null,
  }));
}

type ComparableRow = { id: string; subject_id: string | null; format: QuestionFormat; statement: string; options: unknown };

const toComparable = (r: ComparableRow) => ({
  id: r.id,
  group: r.subject_id,
  text: comparableText({ statement: r.statement, options: r.format === "multiple_choice" ? optionsOf(r.format, r.options) : [] }),
});

/**
 * Pending inéditas too similar to another pending one or to an approved one of the same matéria: generation only
 * compares with what the requester sees, so two people can generate the same question (the admin keeps one).
 */
async function queueLookalikes(queue: ComparableRow[]) {
  const subjects = [...new Set(queue.flatMap((q) => (q.subject_id ? [q.subject_id] : [])))];
  if (!subjects.length) return new Map<string, string>();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("questions")
    .select("id, subject_id, format, statement, options")
    .eq("origin", "ai")
    .eq("review_status", "approved")
    .in("subject_id", subjects)
    .order("created_at", { ascending: false })
    .limit(APPROVED_COMPARE_LIMIT);
  if (error) console.error("Reading approved inéditas to compare failed", error.message);
  return findLookalikes(queue.map(toComparable), (data ?? []).map(toComparable));
}

/** How many inéditas wait for review (the tab's count). */
export async function pendingIneditaCount(): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.from("questions").select("id").eq("origin", "ai").eq("review_status", "pending").limit(1000);
  return data?.length ?? 0;
}
