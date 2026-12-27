import "server-only";

import { displayNames } from "@/lib/forum/queries";
import { createClient } from "@/lib/supabase/server";
import { optionsOf, type Option, type QuestionFormat } from "./model";

// Admin-only reads for the inéditas review queue (decision 0014): the page calls notFound() for anyone else, and RLS
// only returns other people's pending inéditas, and question_answer_key their answers, to admins.

const QUEUE_LIMIT = 100;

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
      `id, format, statement, options, ai_basis, difficulty, created_by, created_at, reviewed_at,
       banca:bancas!questions_banca_id_fkey ( name ), subject:subjects ( name ), topic:subject_topics ( name )`,
    )
    .eq("origin", "ai")
    .eq("review_status", status)
    .order(status === "pending" ? "created_at" : "reviewed_at", { ascending: status === "pending" })
    .limit(QUEUE_LIMIT);
  if (error) throw error;
  const rows = data ?? [];
  if (!rows.length) return [];
  const [keys, names] = await Promise.all([
    supabase.rpc("question_answer_key", { question_ids: rows.map((r) => r.id) }),
    displayNames(supabase, rows.map((r) => r.created_by)),
  ]);
  if (keys.error) throw keys.error;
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
  }));
}

/** How many inéditas wait for review (the tab's count). */
export async function pendingIneditaCount(): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.from("questions").select("id").eq("origin", "ai").eq("review_status", "pending").limit(1000);
  return data?.length ?? 0;
}
