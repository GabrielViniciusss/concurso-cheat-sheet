import "server-only";

import { displayNames } from "@/lib/forum/queries";
import { createClient } from "@/lib/supabase/server";
import { optionsOf, type Option, type QuestionFormat } from "./model";

// Admin-only reads for the review of own questions proposed to the bank (decision 0016): the page calls notFound()
// for anyone else, and RLS only returns other people's own questions, and question_answer_key their answers, to
// admins.

const QUEUE_LIMIT = 100;

export type ProposedQuestion = {
  id: string;
  format: QuestionFormat;
  statement: string;
  options: Option[];
  answer: string | null;
  explanation: string | null;
  difficulty: number | null;
  subject: string | null;
  topic: string | null;
  authorName: string;
  proposedAt: string;
  /** The version the admin reads; accepting another one is refused. */
  updatedAt: string;
};

/** Proposed questions, the oldest proposal first, with the author's answer key and explanation. */
export async function proposedQuestions(): Promise<ProposedQuestion[]> {
  const supabase = await createClient();
  // List the columns: `answer` is not selectable through the API; it comes from question_answer_key.
  const { data, error } = await supabase
    .from("questions")
    .select(
      `id, format, statement, options, difficulty, owner_id, proposed_at, updated_at,
       subject:subjects ( name ), topic:subject_topics ( name )`,
    )
    .eq("origin", "manual")
    .not("proposed_at", "is", null)
    .order("proposed_at")
    .limit(QUEUE_LIMIT);
  if (error) throw error;
  const rows = data ?? [];
  if (!rows.length) return [];
  const [keys, names] = await Promise.all([
    supabase.rpc("question_answer_key", { question_ids: rows.map((r) => r.id) }),
    displayNames(supabase, rows.map((r) => r.owner_id)),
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
    difficulty: r.difficulty,
    subject: r.subject?.name ?? null,
    topic: r.topic?.name ?? null,
    authorName: r.owner_id ? (names.get(r.owner_id) ?? "Estudante") : "Estudante",
    proposedAt: r.proposed_at!,
    updatedAt: r.updated_at,
  }));
}

/** How many proposals wait for review (the tab's count). */
export async function proposedQuestionCount(): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.from("questions").select("id").eq("origin", "manual").not("proposed_at", "is", null).limit(1000);
  return data?.length ?? 0;
}
