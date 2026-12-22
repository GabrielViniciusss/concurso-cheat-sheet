import "server-only";
import { AiError, aiErrorMessage, generateJson } from "@/lib/ai";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import {
  CLASSIFY_JOB,
  CLASSIFY_SYSTEM,
  byNumber,
  changes,
  classificationSchema,
  classifyPrompt,
  nextChunk,
  planClassification,
  sanitize,
  summarize,
  type ClassifyJobState,
  type ClassifySummary,
} from "./ai-classify";
import { unescapeMarkdown } from "./model";
import { examQuestionIds, getPriorExam, getQuestions, listSubjects } from "./queries";

export class ClassifyError extends Error {}
export const CLASSIFY_FAILED = "A classificação falhou nesta parte. Tente de novo.";

// Below the route's maxDuration (300 s), with room for the database writes.
const BUDGET_MS = 240_000;
const STEP_LOCK_MS = 290_000;

type JobRow = { id: string; status: string; state: ClassifyJobState; error: string | null; updated_at: string };

async function checkingExam(examId: string) {
  const exam = await getPriorExam(examId);
  if (!exam?.canEdit || exam.status !== "review") throw new ClassifyError("Esta prova não pode mais ser editada.");
  return exam;
}

async function readJob(examId: string, jobId?: string) {
  const supabase = await createClient();
  let query = supabase.from("ai_jobs").select("id, status, state, error, updated_at").eq("kind", CLASSIFY_JOB).eq("target_id", examId);
  if (jobId) query = query.eq("id", jobId);
  const { data } = await query.order("created_at", { ascending: false }).limit(1).maybeSingle();
  return (data as unknown as JobRow | null) ?? null;
}

/** The latest classification of an exam by this person, for the conference screen. */
export async function latestClassification(examId: string, ids: string[]) {
  const job = await readJob(examId);
  if (!job) return null;
  return { summary: summarize(job.id, job.state, ids, job.error), divergent: job.state.divergent };
}

async function save(jobId: string, state: ClassifyJobState, extra: { status?: "running" | "done"; error?: string | null } = {}) {
  const supabase = await createClient();
  await supabase
    .from("ai_jobs")
    .update({ state: state as unknown as NonNullable<Json>, step: state.done.length, total_steps: Math.max(state.total, 1), status: extra.status ?? "running", error: extra.error ?? null })
    .eq("id", jobId);
}

async function start(examId: string, overwrite: boolean, total: number) {
  const supabase = await createClient();
  // One classification per exam: a new run replaces the old one (its work is already saved on the questions).
  await supabase.from("ai_jobs").delete().eq("kind", CLASSIFY_JOB).eq("target_id", examId);
  const state: ClassifyJobState = { examId, overwrite, total, done: [], filled: 0, divergent: {}, skipped: 0 };
  const { data, error } = await supabase
    .from("ai_jobs")
    .insert({ kind: CLASSIFY_JOB, target_id: examId, total_steps: Math.max(total, 1), state: state as unknown as NonNullable<Json> })
    .select("id, status, state, error, updated_at")
    .single();
  if (error || !data) throw new ClassifyError("Não deu para começar a classificação. Tente de novo.");
  return data as unknown as JobRow;
}

// Only one request runs a chunk: the claim succeeds only if nobody touched the job since it was read.
async function claim(job: JobRow) {
  if (job.state.startedAt && Date.now() - job.state.startedAt < STEP_LOCK_MS) return false;
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_jobs")
    .update({ state: { ...job.state, startedAt: Date.now() } as unknown as NonNullable<Json> })
    .eq("id", job.id)
    .eq("updated_at", job.updated_at)
    .select("id");
  return (data?.length ?? 0) > 0;
}

/**
 * Classifies the next chunk of an exam's questions and saves the suggestions with the person's own client (RLS: the
 * uploader edits questions of an exam in review). Without `jobId` it starts a new run. `busy` = another request is
 * running this job's chunk; ask again a bit later.
 */
export async function advanceClassification(
  examId: string,
  userId: string,
  options: { jobId?: string; overwrite?: boolean },
): Promise<ClassifySummary & { busy?: boolean }> {
  const exam = await checkingExam(examId);
  const ids = await examQuestionIds(examId);
  let job = options.jobId ? await readJob(examId, options.jobId) : await start(examId, !!options.overwrite, ids.length);
  if (!job) throw new ClassifyError("Classificação não encontrada. Comece de novo.");

  const state: ClassifyJobState = { ...job.state, startedAt: undefined, total: ids.length };
  const chunk = nextChunk(ids, state.done);
  if (!chunk.length) {
    if (job.status !== "done") await save(job.id, state, { status: "done" });
    return summarize(job.id, state, ids);
  }
  if (!(await claim(job))) return { ...summarize(job.id, state, ids), busy: true };
  job = { ...job, state };

  try {
    const [questions, subjects] = await Promise.all([getQuestions(chunk), listSubjects()]);
    const { data } = await generateJson(classificationSchema, {
      userId,
      tier: "light",
      effort: "low",
      maxOutputTokens: 8_192,
      budgetMs: BUDGET_MS,
      system: CLASSIFY_SYSTEM,
      turns: [
        {
          role: "user",
          text: classifyPrompt(
            { banca: exam.banca?.name ?? null, year: exam.year, organization: exam.organization, role: exam.role },
            subjects.map((s) => s.name),
            questions.map((q) => ({
              number: q.number ?? 0,
              format: q.format,
              statement: unescapeMarkdown(q.statement),
              options: q.options.map((o) => ({ letter: o.letter, text: unescapeMarkdown(o.text) })),
              context: q.context ? unescapeMarkdown(q.context.text) : null,
              officialAnswer: q.key?.answer ?? null,
              annulled: q.status === "annulled",
              currentSubject: q.subject?.name ?? null,
            })),
          ),
        },
      ],
    });

    const supabase = await createClient();
    const items = byNumber(data.questions);
    const subjectIds = new Map<string, string>();
    const ensureSubject = async (name: string) => {
      const key = name.toLowerCase();
      if (!subjectIds.has(key)) {
        const { data: id, error } = await supabase.rpc("ensure_subject", { subject_name: name });
        if (error || !id) throw new ClassifyError("Não deu para salvar a matéria. Tente de novo.");
        subjectIds.set(key, id);
      }
      return subjectIds.get(key)!;
    };

    for (const q of questions) {
      const item = q.number !== null ? items.get(q.number) : undefined;
      if (!item) {
        state.skipped += 1;
        state.done.push(q.id);
        continue;
      }
      const suggestion = sanitize(q.format, item);
      const plan = planClassification(
        {
          format: q.format,
          subject: q.subject?.name ?? null,
          topic: q.topic?.name ?? null,
          difficulty: q.difficulty,
          explanation: q.key?.explanation ?? null,
          answer: q.key?.answer ?? null,
          annulled: q.status === "annulled",
          flags: q.flags,
        },
        suggestion,
        { overwrite: state.overwrite },
      );

      if (changes(plan)) {
        const patch: { subject_id?: string; subject_topic_id?: string | null; difficulty?: number; explanation?: string; flags?: string[] } = {};
        const subjectId = plan.subject ? await ensureSubject(plan.subject) : (q.subject?.id ?? null);
        if (plan.subject) patch.subject_id = subjectId!;
        if (plan.topic !== undefined && subjectId) {
          if (plan.topic === null) patch.subject_topic_id = null;
          else {
            const { data: topicId } = await supabase.rpc("ensure_subject_topic", { target_subject: subjectId, topic_name: plan.topic });
            patch.subject_topic_id = topicId ?? null;
          }
        }
        if (plan.difficulty !== undefined) patch.difficulty = plan.difficulty;
        if (plan.explanation !== undefined) patch.explanation = plan.explanation;
        if (plan.flags !== undefined) patch.flags = plan.flags;
        const { error } = await supabase.from("questions").update(patch).eq("id", q.id).eq("prior_exam_id", examId);
        if (error) throw new ClassifyError("Não deu para salvar as sugestões. Tente de novo.");
        if (plan.subject || plan.topic || plan.difficulty || plan.explanation) state.filled += 1;
      }
      if (plan.divergent && suggestion.answer) state.divergent[q.id] = suggestion.answer;
      else if (plan.divergent === false || q.status === "annulled" || !q.key?.answer) delete state.divergent[q.id];
      state.done.push(q.id);
    }

    const summary = summarize(job.id, state, ids);
    await save(job.id, state, { status: summary.finished ? "done" : "running" });
    return summary;
  } catch (error) {
    // The chunk is not marked done: trying again sends the same questions (the ones already saved are kept).
    const message = error instanceof ClassifyError ? error.message : error instanceof AiError ? aiErrorMessage(error) : CLASSIFY_FAILED;
    await save(job.id, state, { error: message });
    if (!(error instanceof AiError || error instanceof ClassifyError)) console.error("classification chunk failed", error);
    throw error;
  }
}
