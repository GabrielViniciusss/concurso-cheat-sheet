import "server-only";
import { isUuid } from "@/lib/exams/queries";
import { createClient } from "@/lib/supabase/server";
import { readCorrection, readRubric, type Correction, type Rubric } from "./model";

// Reads go through the signed-in client: RLS keeps every theme and attempt to its owner.

export type EssayPrompt = {
  id: string;
  userExamId: string;
  origin: "user" | "ai";
  title: string;
  statement: string;
  minLines: number | null;
  maxLines: number | null;
  maxScore: number | null;
  rubric: Rubric | null;
  createdAt: string;
};

export type EssayAttempt = {
  id: string;
  promptId: string;
  text: string;
  limitMinutes: number | null;
  startedAt: string;
  submittedAt: string | null;
  updatedAt: string;
  correction: Correction | null;
  correctedAt: string | null;
  rewrite: string | null;
};

const PROMPT_COLUMNS = "id, user_exam_id, origin, title, statement, min_lines, max_lines, max_score, rubric, created_at";
const ATTEMPT_COLUMNS = "id, prompt_id, text, limit_minutes, started_at, submitted_at, updated_at, correction, corrected_at, rewrite";

type PromptRow = {
  id: string;
  user_exam_id: string;
  origin: string;
  title: string;
  statement: string;
  min_lines: number | null;
  max_lines: number | null;
  max_score: number | null;
  rubric: unknown;
  created_at: string;
};

type AttemptRow = {
  id: string;
  prompt_id: string;
  text: string;
  limit_minutes: number | null;
  started_at: string;
  submitted_at: string | null;
  updated_at: string;
  correction: unknown;
  corrected_at: string | null;
  rewrite: string | null;
};

export function toPrompt(row: PromptRow): EssayPrompt {
  return {
    id: row.id,
    userExamId: row.user_exam_id,
    origin: row.origin === "ai" ? "ai" : "user",
    title: row.title,
    statement: row.statement,
    minLines: row.min_lines,
    maxLines: row.max_lines,
    maxScore: row.max_score === null ? null : Number(row.max_score),
    rubric: readRubric(row.rubric),
    createdAt: row.created_at,
  };
}

export function toAttempt(row: AttemptRow): EssayAttempt {
  return {
    id: row.id,
    promptId: row.prompt_id,
    text: row.text,
    limitMinutes: row.limit_minutes,
    startedAt: row.started_at,
    submittedAt: row.submitted_at,
    updatedAt: row.updated_at,
    correction: readCorrection(row.correction),
    correctedAt: row.corrected_at,
    rewrite: row.rewrite,
  };
}

export type PromptSummary = EssayPrompt & { attempts: number; submitted: number; best: { total: number; max: number } | null; draftId: string | null };

export async function listPrompts(userExamId: string): Promise<PromptSummary[]> {
  if (!isUuid(userExamId)) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("essay_prompts")
    .select(`${PROMPT_COLUMNS}, attempts:essay_attempts ( id, submitted_at, correction )`)
    .eq("user_exam_id", userExamId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => {
    const attempts = (row.attempts ?? []) as { id: string; submitted_at: string | null; correction: unknown }[];
    let best: PromptSummary["best"] = null;
    for (const a of attempts) {
      const c = readCorrection(a.correction);
      if (c && c.max > 0 && (!best || c.total / c.max > best.total / best.max)) best = { total: c.total, max: c.max };
    }
    return {
      ...toPrompt(row as PromptRow),
      attempts: attempts.length,
      submitted: attempts.filter((a) => a.submitted_at).length,
      best,
      draftId: attempts.find((a) => !a.submitted_at)?.id ?? null,
    };
  });
}

export async function getPrompt(promptId: string): Promise<(EssayPrompt & { attempts: EssayAttempt[] }) | null> {
  if (!isUuid(promptId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("essay_prompts")
    .select(`${PROMPT_COLUMNS}, attempts:essay_attempts ( ${ATTEMPT_COLUMNS} )`)
    .eq("id", promptId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const attempts = ((data.attempts ?? []) as AttemptRow[]).map(toAttempt).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return { ...toPrompt(data as PromptRow), attempts };
}

export async function getAttempt(attemptId: string): Promise<(EssayAttempt & { prompt: EssayPrompt }) | null> {
  if (!isUuid(attemptId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("essay_attempts")
    .select(`${ATTEMPT_COLUMNS}, prompt:essay_prompts!inner ( ${PROMPT_COLUMNS} )`)
    .eq("id", attemptId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.prompt) return null;
  return { ...toAttempt(data as AttemptRow), prompt: toPrompt(data.prompt as PromptRow) };
}

export type AttemptHistoryItem = {
  id: string;
  promptId: string;
  promptTitle: string;
  startedAt: string;
  submittedAt: string | null;
  correction: Correction | null;
};

/** Every attempt of a concurso, newest first, across themes (without the texts). */
export async function listAttempts(userExamId: string, limit = 50): Promise<AttemptHistoryItem[]> {
  if (!isUuid(userExamId)) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("essay_attempts")
    .select("id, prompt_id, started_at, submitted_at, correction, prompt:essay_prompts!inner ( title, user_exam_id )")
    .eq("prompt.user_exam_id", userExamId)
    .order("started_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    promptId: row.prompt_id,
    promptTitle: (row.prompt as { title: string }).title,
    startedAt: row.started_at,
    submittedAt: row.submitted_at,
    correction: readCorrection(row.correction),
  }));
}
