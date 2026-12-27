import "server-only";

import { generateJson } from "@/lib/ai";
import { searchSections, terms } from "@/lib/materials/search";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import {
  GENERATE_SYSTEM,
  SOLVE_SYSTEM,
  aiBasis,
  comparableText,
  generatePrompt,
  generatedSchema,
  normalizeAnswer,
  normalizeGenerated,
  solvePrompt,
  solvedSchema,
  type MaterialExcerpt,
  type NormalizedQuestion,
  type Sample,
} from "./inedita-prompts";
import { optionsOf, sourceLine, type QuestionFormat } from "./model";
import { baseLine, computeProfile, fold, profileSummary } from "./profile";
import { loadBancaQuestions } from "./profile-queries";
import { checkSimilarity } from "./similarity";

/** Whole run (two AI calls) stays below the page's maxDuration of 300 s. */
const TOTAL_BUDGET_MS = 270_000;
const SOLVE_MIN_MS = 25_000;
const SOLVE_MAX_MS = 75_000;
const COMPARE_LIMIT = 3000;
const PENDING_COMPARE_LIMIT = 1000;

export type IneditaRequest = {
  userId: string;
  subject: { id: string; name: string };
  topic: string;
  count: number;
  /** "auto" follows the banca's dominant format. */
  format: QuestionFormat | "auto";
  banca: { id: string; name: string } | null;
};

export type IneditaOutcome = {
  created: string[];
  discarded: { similar: number; mismatch: number; invalid: number };
  format: QuestionFormat;
  smallSample: boolean;
};

export class IneditaError extends Error {}

/** Matérias of the concurso's edital, with their topics, for the form. */
export async function ineditaSubjects(roleId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("edital_topics")
    .select("subject_id, text, position, subject:subjects ( id, name )")
    .eq("role_id", roleId)
    .is("retired_at", null)
    .not("subject_id", "is", null)
    .order("position");
  if (error) throw error;
  const subjects = new Map<string, { id: string; name: string; topics: string[] }>();
  for (const row of data ?? []) {
    if (!row.subject) continue;
    const entry = subjects.get(row.subject.id) ?? { id: row.subject.id, name: row.subject.name, topics: [] };
    const topic = row.text.trim().slice(0, 300);
    if (topic && !entry.topics.includes(topic)) entry.topics.push(topic);
    subjects.set(row.subject.id, entry);
  }
  return [...subjects.values()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

function matchesTopic(text: string, topic: string) {
  const wanted = terms(topic);
  if (!wanted.length) return false;
  const body = fold(text);
  return wanted.filter((t) => body.includes(t)).length >= Math.ceil(wanted.length / 2);
}

/** Up to 3 original questions of the banca and matéria, on the topic when there are any: style samples. */
async function styleSamples(bancaId: string, subjectId: string, topic: string): Promise<Sample[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("questions")
    .select(
      `id, number, format, statement, options, context:question_contexts ( text ), topic:subject_topics ( name ),
       exam:prior_exams!inner ( year, organization, role, banca:bancas ( name ) )`,
    )
    .eq("origin", "original")
    .eq("hidden", false)
    .eq("subject_id", subjectId)
    .eq("exam.banca_id", bancaId)
    .eq("exam.status", "published")
    .eq("exam.hidden", false)
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = (data ?? []).sort((a, b) => (b.exam?.year ?? 0) - (a.exam?.year ?? 0));
  const onTopic = topic ? rows.filter((r) => matchesTopic(`${r.topic?.name ?? ""} ${r.statement}`, topic)) : [];
  const picked = [...onTopic, ...rows.filter((r) => !onTopic.includes(r))].slice(0, 3);
  return picked.map((r) => ({
    source: sourceLine({ banca: r.exam?.banca?.name, year: r.exam?.year, organization: r.exam?.organization, role: r.exam?.role, number: r.number }),
    context: r.context?.text ? r.context.text.slice(0, 1500) : null,
    statement: r.statement.slice(0, 2500),
    options: r.format === "multiple_choice" ? optionsOf(r.format, r.options) : [],
    format: r.format,
  }));
}

/** Sections of the person's own materials on the topic (a link to a global material reads the global text). */
async function materialExcerpts(userId: string, query: string): Promise<MaterialExcerpt[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("materials")
    .select("id, title, content, global:global_materials ( content )")
    .eq("owner_id", userId)
    .in("kind", ["markdown", "note"])
    .order("updated_at", { ascending: false })
    .limit(300);
  const materials = (data ?? []).flatMap((m) => {
    const content = m.content ?? m.global?.content ?? null;
    return content ? [{ id: m.id, title: m.title, content }] : [];
  });
  return searchSections(materials, query, 3, 1800).map((h) => ({ title: h.title, heading: h.heading, excerpt: h.excerpt }));
}

/** Statements (with options) already in the bank for the matéria: originals and earlier inéditas. */
async function bankTexts(subjectId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("questions")
    .select("format, statement, options")
    .eq("subject_id", subjectId)
    .in("origin", ["original", "ai"])
    .order("created_at", { ascending: false })
    .limit(COMPARE_LIMIT);
  return (data ?? []).map((q) => comparableText({ statement: q.statement, options: q.format === "multiple_choice" ? optionsOf(q.format, q.options) : [] }));
}

/**
 * Other people's inéditas still waiting for review, same matéria and banca: the requester cannot see them, so the
 * check above would miss a near-duplicate generated by someone else. Read with the service role and used only for the
 * comparison; nothing of them reaches the requester but the count of discarded questions.
 */
async function othersPendingTexts(userId: string, subjectId: string, bancaId: string | null) {
  let query = createAdminClient()
    .from("questions")
    .select("format, statement, options")
    .eq("origin", "ai")
    .eq("review_status", "pending")
    .eq("subject_id", subjectId)
    .or(`created_by.is.null,created_by.neq.${userId}`);
  query = bancaId ? query.eq("banca_id", bancaId) : query.is("banca_id", null);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(PENDING_COMPARE_LIMIT);
  if (error) console.error("Reading pending inéditas to compare failed", error.message);
  return (data ?? []).map((q) => comparableText({ statement: q.statement, options: q.format === "multiple_choice" ? optionsOf(q.format, q.options) : [] }));
}

/**
 * Writes inéditas (spec §4.5): profile + samples + materials → one heavy call; code drops the ones too close to
 * the bank; a light call solves the rest without the key and mismatches are dropped; survivors enter the shared
 * bank pending review: the creator sees them at once, everyone else once an admin approves them. The caller has already checked who asks (requireUser) and that the matéria is in their edital.
 */
export async function generateIneditas(request: IneditaRequest): Promise<IneditaOutcome> {
  const deadline = Date.now() + TOTAL_BUDGET_MS;

  const [bancaQuestions, samples, excerpts, bank, othersPending] = await Promise.all([
    request.banca ? loadBancaQuestions(request.banca.id) : Promise.resolve([]),
    request.banca ? styleSamples(request.banca.id, request.subject.id, request.topic) : Promise.resolve([]),
    materialExcerpts(request.userId, `${request.topic} ${request.subject.name}`),
    bankTexts(request.subject.id),
    othersPendingTexts(request.userId, request.subject.id, request.banca?.id ?? null),
  ]);
  const existing = [...bank, ...othersPending];
  const profile = computeProfile(bancaQuestions);
  const format: QuestionFormat =
    request.format !== "auto"
      ? request.format
      : profile.base.questions && profile.formats.true_false >= 0.5
        ? "true_false"
        : "multiple_choice";

  const { data: generated } = await generateJson(generatedSchema, {
    userId: request.userId,
    tier: "heavy",
    effort: "high",
    system: GENERATE_SYSTEM,
    turns: [
      {
        role: "user",
        text: generatePrompt({
          count: request.count,
          format,
          subject: request.subject.name,
          topic: request.topic,
          banca: request.banca?.name ?? null,
          profile: request.banca ? profileSummary(profile, request.banca.name) : "Concurso sem banca definida: use o estilo comum das grandes bancas.",
          samples,
          materials: excerpts,
        }),
      },
    ],
    maxOutputTokens: 16_384,
    budgetMs: Math.max(30_000, deadline - Date.now() - SOLVE_MIN_MS - 10_000),
  });

  const discarded = { similar: 0, mismatch: 0, invalid: 0 };
  const valid: NormalizedQuestion[] = [];
  for (const raw of generated.questions.slice(0, request.count)) {
    const q = normalizeGenerated(raw, format);
    if (q) valid.push(q);
    else discarded.invalid += 1;
  }
  discarded.invalid += Math.max(0, request.count - generated.questions.length);

  const verdicts = checkSimilarity(valid.map(comparableText), existing);
  const distinct = valid.filter((_, i) => verdicts[i].tooSimilar === null);
  discarded.similar = valid.length - distinct.length;

  let survivors: NormalizedQuestion[] = [];
  if (distinct.length) {
    const left = deadline - Date.now();
    if (left < SOLVE_MIN_MS) throw new IneditaError("A IA demorou demais para escrever as questões. Tente de novo com menos questões.");
    const { data: solved } = await generateJson(solvedSchema, {
      userId: request.userId,
      tier: "light",
      effort: "medium",
      system: SOLVE_SYSTEM,
      turns: [{ role: "user", text: `Resolva:\n\n${solvePrompt(distinct)}` }],
      maxOutputTokens: 8_192,
      budgetMs: Math.min(SOLVE_MAX_MS, left - 5_000),
    });
    const answers = new Map(solved.answers.map((a) => [a.number, a.answer]));
    survivors = distinct.filter((q, i) => {
      const answer = answers.get(i + 1);
      return answer !== undefined && normalizeAnswer(q.format, answer) === q.answer;
    });
    discarded.mismatch = distinct.length - survivors.length;
  }

  const created = survivors.length ? await insertIneditas(request, survivors, profile.base.questions ? baseLine(profile.base) : null) : [];
  return { created, discarded, format, smallSample: !!request.banca && profile.smallSample };
}

// The model's short topic names the shared assunto; an edital topic is often a long list of items.
function topicName(request: IneditaRequest, q: NormalizedQuestion) {
  return (q.topic || request.topic).slice(0, 120);
}

async function insertIneditas(request: IneditaRequest, questions: NormalizedQuestion[], base: string | null) {
  const admin = createAdminClient();
  const topicIds = new Map<string, string | null>();
  for (const q of questions) {
    const name = topicName(request, q);
    if (!name || topicIds.has(name)) continue;
    const { data } = await admin.rpc("ensure_subject_topic", { target_subject: request.subject.id, topic_name: name });
    topicIds.set(name, data ?? null);
  }
  const { data, error } = await admin
    .from("questions")
    .insert(
      questions.map((q) => ({
        origin: "ai" as const,
        owner_id: null,
        banca_id: request.banca?.id ?? null,
        format: q.format,
        statement: q.statement,
        options: q.options as unknown as NonNullable<Json>,
        answer: q.answer,
        status: "valid" as const,
        subject_id: request.subject.id,
        subject_topic_id: topicIds.get(topicName(request, q)) ?? null,
        difficulty: q.difficulty,
        explanation: q.explanation || null,
        ai_basis: aiBasis({ topic: request.topic || q.topic, banca: request.banca?.name ?? null, base, basis: q.basis }),
        created_by: request.userId,
        // Only the creator (and admins) see it until an admin reviews it (decision 0014).
        review_status: "pending",
      })),
    )
    .select("id");
  if (error) {
    console.error("Saving inéditas failed", error.message);
    throw new IneditaError("As questões foram escritas, mas não deu para salvá-las. Tente de novo.");
  }
  return data.map((r) => r.id);
}
