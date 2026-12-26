import "server-only";
import { createClient } from "@/lib/supabase/server";
import { errorNotebook } from "@/lib/questions/queries";
import type { AnswerFact, CoverageTopic } from "./model";

// Reads for the Desempenho page. Bounded: answers from the last 12 months (first attempts only, at most
// MAX_ANSWERS rows), topics of one cargo, done blocks of one concurso. Aggregation happens in model.ts.

export const MAX_ANSWERS = 5000;
const MONTHS = 12;

export type EditalTopicRow = {
  id: string;
  discipline: string;
  text: string;
  subjectId: string | null;
  subjectName: string | null;
  subjectTopicId: string | null;
  hasMaterial: boolean;
};

/** The cargo's edital topics, with their subject and whether one of the person's own materials is linked. */
export async function editalTopics(roleId: string): Promise<EditalTopicRow[]> {
  const supabase = await createClient();
  // material_topics is owner-only under RLS: only the person's own links count.
  const { data, error } = await supabase
    .from("edital_topics")
    .select("id, discipline, text, subject_id, subject_topic_id, subject:subjects ( name ), links:material_topics ( material_id )")
    .eq("role_id", roleId)
    .is("retired_at", null)
    .order("position")
    .limit(2000);
  if (error) throw error;
  return (data ?? []).map((t) => ({
    id: t.id,
    discipline: t.discipline,
    text: t.text,
    subjectId: t.subject_id,
    subjectName: (t.subject as { name: string } | null)?.name ?? t.discipline,
    subjectTopicId: t.subject_topic_id,
    hasMaterial: (t.links ?? []).length > 0,
  }));
}

/**
 * First answers of the last 12 months, newest first. `capped` when the limit cut older ones. Questions the person
 * reported leave their numbers (spec §4.5), and so do questions annulled after they answered.
 */
export async function firstAnswers(userId: string, now: Date): Promise<{ facts: AnswerFact[]; capped: boolean }> {
  const since = new Date(now);
  since.setMonth(since.getMonth() - MONTHS);
  const supabase = await createClient();
  const [{ data, error }, reports] = await Promise.all([
    supabase
      .from("question_answers")
      .select("question_id, correct, answered_at, question:questions ( status, subject_id, subject_topic_id, subject:subjects ( name ), subject_topic:subject_topics ( name ) )")
      .eq("user_id", userId)
      .eq("first_attempt", true)
      .not("correct", "is", null)
      .gte("answered_at", since.toISOString())
      .order("answered_at", { ascending: false })
      .limit(MAX_ANSWERS),
    supabase.from("question_reports").select("question_id").eq("user_id", userId),
  ]);
  if (error) throw error;
  if (reports.error) throw reports.error;
  const reported = new Set((reports.data ?? []).map((r) => r.question_id));
  type Question = { status: string; subject_id: string | null; subject_topic_id: string | null; subject: { name: string } | null; subject_topic: { name: string } | null } | null;
  const kept = (data ?? []).filter((row) => !reported.has(row.question_id) && (row.question as Question)?.status !== "annulled");
  const facts = kept.map((row) => {
    const q = row.question as Question;
    return {
      correct: row.correct === true,
      answeredAt: row.answered_at,
      subjectId: q?.subject_id ?? null,
      subjectName: q?.subject?.name ?? null,
      topicId: q?.subject_topic_id ?? null,
      topicName: q?.subject_topic?.name ?? null,
    };
  });
  return { facts, capped: (data ?? []).length >= MAX_ANSWERS };
}

/** Edital topics marked in a block already done, in this concurso's schedules. */
export async function doneTopicIds(userExamId: string): Promise<Set<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("schedule_block_topics")
    .select("topic_id, block:schedule_blocks!inner ( done_at, session:schedule_sessions!inner ( schedule:schedules!inner ( user_exam_id ) ) )")
    .eq("block.session.schedule.user_exam_id", userExamId)
    .not("block.done_at", "is", null)
    .limit(5000);
  if (error) throw error;
  return new Set((data ?? []).map((row) => row.topic_id));
}

/** Pending errors (last answer wrong) per subject id. */
export async function pendingErrorsBySubject(): Promise<{ bySubject: Map<string, number>; total: number }> {
  const entries = (await errorNotebook()).filter((e) => e.pending);
  const bySubject = new Map<string, number>();
  if (!entries.length) return { bySubject, total: 0 };
  const supabase = await createClient();
  const ids = entries.slice(0, 2000).map((e) => e.questionId);
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await supabase.from("questions").select("id, subject_id").in("id", ids.slice(i, i + 150));
    if (error) throw error;
    for (const q of data ?? []) if (q.subject_id) bySubject.set(q.subject_id, (bySubject.get(q.subject_id) ?? 0) + 1);
  }
  return { bySubject, total: entries.length };
}

/** Coverage rows: material, done block and answered question per edital topic. */
export function coverageTopics(topics: EditalTopicRow[], done: Set<string>, facts: AnswerFact[]): CoverageTopic[] {
  const answeredTopics = new Set(facts.flatMap((f) => (f.topicId ? [f.topicId] : [])));
  return topics.map((t) => ({
    id: t.id,
    discipline: t.discipline,
    text: t.text,
    hasMaterial: t.hasMaterial,
    blockDone: done.has(t.id),
    answered: t.subjectTopicId ? answeredTopics.has(t.subjectTopicId) : null,
  }));
}
