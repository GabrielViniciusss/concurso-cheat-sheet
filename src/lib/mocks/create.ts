import "server-only";

import { readRules, type RuleBlock } from "@/lib/exams/rules";
import { bancaProfile } from "@/lib/questions/profile-queries";
import { sourceLine } from "@/lib/questions/model";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import {
  bankMockTitle,
  blockCounts,
  defaultDisciplines,
  defaultPenalty,
  disciplineWeights,
  mockRulesFor,
  pickBlock,
  scaledDuration,
  type Candidate,
  type DisciplineInfo,
  type MockSize,
  type QuestionFormat,
} from "./build";
import { allocate, parseKey, type MockRules } from "./score";

// Creates simulados with the person's own Supabase client: RLS decides which questions exist and that the
// concurso is theirs. Callers check the session first (actions call requireUser; the chat runs inside a request).

export type BankMockOptions = {
  title?: string;
  /** Default: the full exam of the rules. */
  size?: MockSize;
  /** undefined: the edital's time, proportional to the size; null: no timer. */
  durationMinutes?: number | null;
  /** Edital disciplines of each rule block (same order); default: matched by name (one block: all). */
  disciplines?: string[][];
  /** Concurso without rule blocks: the single block to build. */
  custom?: { questions: number; format: QuestionFormat; penalty: number };
};

export type BlockShortage = { block: number; name: string; missing: number };
export type CreateMockResult = { id: string; shortages: BlockShortage[] } | { error: string };

const PAGE = 1000;
const MAX_CANDIDATES = 10_000;
const MAX_ANSWERS = 20_000;
const NO_SUBJECT = "none";
const DEFAULT_CUSTOM = { questions: 20, format: "multiple_choice" as QuestionFormat, penalty: 0 };

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function loadConcurso(supabase: Supabase, userId: string, userExamId: string) {
  const { data } = await supabase
    .from("user_exams")
    .select("id, exam:exams!user_exams_exam_id_fkey ( banca_id ), role:exam_roles!user_exams_role_id_exam_id_fkey ( id, rules )")
    .eq("id", userExamId)
    .eq("user_id", userId)
    .maybeSingle();
  const row = data as unknown as { id: string; exam: { banca_id: string | null } | null; role: { id: string; rules: unknown } | null } | null;
  if (!row?.exam || !row.role) return null;
  return { bancaId: row.exam.banca_id, roleId: row.role.id, rules: readRules(row.role.rules) };
}

/** Edital disciplines in edital order, with their matérias (subjects) and number of topics. */
export async function editalDisciplines(roleId: string): Promise<DisciplineInfo[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("edital_topics").select("discipline, subject_id").eq("role_id", roleId).is("retired_at", null).order("position");
  if (error) throw error;
  const map = new Map<string, DisciplineInfo>();
  for (const row of data ?? []) {
    const name = row.discipline.trim();
    if (!name) continue;
    const entry = map.get(name) ?? { name, subjectIds: [], topics: 0 };
    entry.topics++;
    if (row.subject_id && !entry.subjectIds.includes(row.subject_id)) entry.subjectIds.push(row.subject_id);
    map.set(name, entry);
  }
  return [...map.values()];
}

async function answeredIds(supabase: Supabase, userId: string) {
  const ids = new Set<string>();
  for (let from = 0; from < MAX_ANSWERS; from += PAGE) {
    const { data, error } = await supabase
      .from("question_answers")
      .select("question_id")
      .eq("user_id", userId)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    for (const row of data ?? []) ids.add(row.question_id);
    if (!data || data.length < PAGE) break;
  }
  return ids;
}

type CandidateRow = {
  id: string;
  subject_id: string | null;
  banca_id: string | null;
  prior_exam_id: string | null;
  number: number | null;
  review_status: string | null;
  exam: { banca_id: string | null; status: string; hidden: boolean } | null;
};

/** Valid, visible questions of the format (and matérias), from published exams, inéditas or the person's own. */
async function candidatesFor(supabase: Supabase, userId: string, format: QuestionFormat, subjectIds: string[], bancaId: string | null, answered: Set<string>) {
  const result: Candidate[] = [];
  for (let from = 0; from < MAX_CANDIDATES; from += PAGE) {
    let query = supabase
      .from("questions")
      .select("id, subject_id, banca_id, prior_exam_id, number, review_status, exam:prior_exams ( banca_id, status, hidden )")
      .eq("status", "valid")
      .eq("hidden", false)
      .eq("format", format)
      .or(`owner_id.is.null,owner_id.eq.${userId}`);
    if (subjectIds.length) query = query.in("subject_id", subjectIds);
    const { data, error } = await query.order("id").range(from, from + PAGE - 1);
    if (error) throw error;
    for (const row of (data ?? []) as unknown as CandidateRow[]) {
      if (row.prior_exam_id && (!row.exam || row.exam.status !== "published" || row.exam.hidden)) continue;
      // A rejected inédita stays with its creator but is out of the bank (decision 0014).
      if (row.review_status === "rejected") continue;
      const banca = row.exam?.banca_id ?? row.banca_id;
      result.push({
        id: row.id,
        subjectId: row.subject_id,
        bancaMatch: bancaId !== null && banca === bancaId,
        answered: answered.has(row.id),
        examId: row.prior_exam_id,
        number: row.number,
      });
    }
    if (!data || data.length < PAGE) break;
  }
  return result;
}

async function subjectShares(bancaId: string | null, subjectIds: string[]) {
  if (!bancaId || !subjectIds.length) return null;
  try {
    const profile = await bancaProfile(bancaId, { subjectIds });
    if (!profile.subjects.length) return null;
    return new Map(profile.subjects.map((s) => [s.id, s.share]));
  } catch {
    return null;
  }
}

async function insertMock(
  supabase: Supabase,
  mock: {
    user_exam_id: string;
    kind: "bank" | "prior" | "sheet";
    title: string;
    rules: MockRules;
    duration_minutes: number | null;
    prior_exam_id?: string | null;
    sheet_path?: string | null;
    sheet_format?: QuestionFormat | null;
    sheet_key?: string[] | null;
  },
  items: { position: number; block: number; question_id: string | null }[],
): Promise<{ id: string } | { error: string }> {
  const { data, error } = await supabase
    .from("mock_exams")
    .insert({ ...mock, title: mock.title.slice(0, 200), rules: mock.rules as unknown as NonNullable<Json> })
    .select("id")
    .single();
  if (error || !data) return { error: "Não foi possível criar o simulado. Tente de novo." };
  for (let i = 0; i < items.length; i += 500) {
    const chunk = items.slice(i, i + 500).map((item) => ({ ...item, mock_exam_id: data.id }));
    const { error: itemsError } = await supabase.from("mock_exam_items").insert(chunk);
    if (itemsError) {
      await supabase.from("mock_exams").delete().eq("id", data.id);
      return { error: "Não foi possível criar o simulado. Tente de novo." };
    }
  }
  return { id: data.id };
}

const clampDuration = (minutes: number | null) => (minutes === null ? null : Math.min(1440, Math.max(1, Math.round(minutes))));

/**
 * A simulado from the bank, by the concurso's rules (spec §4.6). Each block's questions are split among its
 * disciplines by the banca's incidence (or the number of edital topics), then picked: the concurso's banca first,
 * then questions never answered, random among equals, never repeated. Fewer questions than asked is not an error:
 * the shortages come back per block.
 */
export async function createBankMock(userId: string, userExamId: string, options: BankMockOptions = {}): Promise<CreateMockResult> {
  const supabase = await createClient();
  const concurso = await loadConcurso(supabase, userId, userExamId);
  if (!concurso) return { error: "Concurso não encontrado." };

  const withRules = concurso.rules.blocks.length > 0;
  const custom = options.custom ?? DEFAULT_CUSTOM;
  const blocks: RuleBlock[] = withRules
    ? concurso.rules.blocks
    : [{ name: "Prova", questions: custom.questions, weight: 1, format: custom.format, penalty: custom.penalty, minScore: null }];
  const size: MockSize = withRules ? (options.size ?? { kind: "full" }) : { kind: "full" };
  if (size.kind === "reduced" && !(size.questions >= 1)) return { error: "Informe quantas questões o simulado deve ter." };
  const counts = blockCounts(blocks, size);
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (total < 1 || total > 500) return { error: "O simulado precisa ter de 1 a 500 questões." };

  const disciplines = await editalDisciplines(concurso.roleId);
  const byName = new Map(disciplines.map((d) => [d.name, d]));
  const chosen = options.disciplines ?? defaultDisciplines(blocks.map((b) => b.name), disciplines.map((d) => d.name));
  if (disciplines.length > 0) {
    for (const [i, block] of blocks.entries()) {
      if (counts[i] === 0) continue;
      const names = (chosen[i] ?? []).filter((name) => byName.has(name));
      if (!names.length) return { error: `Escolha as matérias do bloco “${block.name}”.` };
    }
  }

  const allSubjects = [...new Set(disciplines.flatMap((d) => d.subjectIds))];
  const [answered, shares] = await Promise.all([answeredIds(supabase, userId), subjectShares(concurso.bancaId, allSubjects)]);

  const used = new Set<string>();
  const items: { position: number; block: number; question_id: string }[] = [];
  const picked: number[] = [];
  const shortages: BlockShortage[] = [];
  for (const [i, block] of blocks.entries()) {
    if (counts[i] === 0) {
      picked.push(0);
      continue;
    }
    const infos = disciplines.length ? (chosen[i] ?? []).flatMap((name) => byName.get(name) ?? []) : [];
    let plan: { name: string; subjectIds: string[]; count: number }[];
    if (infos.length) {
      const split = allocate(counts[i], disciplineWeights(infos, shares));
      plan = infos.map((d) => ({ name: d.name, subjectIds: d.subjectIds, count: split.get(d.name) ?? 0 }));
    } else {
      plan = [{ name: block.name, subjectIds: [], count: counts[i] }];
    }
    // A discipline without a matéria in the catalog matches nothing; an empty list would mean "any matéria".
    if (infos.length) plan = plan.map((p) => (p.subjectIds.length ? p : { ...p, subjectIds: [NO_SUBJECT] }));
    const subjectIds = [...new Set(plan.flatMap((p) => p.subjectIds))].filter((id) => id !== NO_SUBJECT);
    const candidates = infos.length && !subjectIds.length ? [] : await candidatesFor(supabase, userId, block.format, subjectIds, concurso.bancaId, answered);
    const result = pickBlock(candidates, plan, used);
    for (const id of result.ids) items.push({ position: items.length + 1, block: i, question_id: id });
    picked.push(result.ids.length);
    if (result.missing > 0) shortages.push({ block: i, name: block.name, missing: result.missing });
  }

  if (!items.length) {
    return {
      error: disciplines.length
        ? "Ainda não há questões no banco para as matérias e o formato deste concurso. Envie uma prova anterior em Questões → Provas ou cadastre questões."
        : "Ainda não há questões no banco neste formato. Envie uma prova anterior em Questões → Provas ou cadastre questões.",
    };
  }

  const fullTotal = blocks.reduce((sum, b) => sum + b.questions, 0);
  const duration =
    options.durationMinutes === undefined ? scaledDuration(withRules ? concurso.rules.durationMinutes : null, fullTotal, total) : options.durationMinutes;
  const created = await insertMock(
    supabase,
    {
      user_exam_id: userExamId,
      kind: "bank",
      title: options.title?.trim() || bankMockTitle(size, items.length, withRules),
      rules: mockRulesFor(blocks, picked, withRules ? concurso.rules.minTotal : null),
      duration_minutes: clampDuration(duration),
    },
    items,
  );
  if ("error" in created) return created;
  return { id: created.id, shortages };
}

export type PriorMockOptions = {
  userExamId: string;
  priorExamId: string;
  /** questions: the exam's questions on screen; sheet: answer sheet beside the booklet PDF. */
  mode: "questions" | "sheet";
  /** Default: 1 for certo/errado, 0 for multiple choice. */
  penalty?: number;
  durationMinutes: number | null;
  /** Sheet only: how many numbers; default the highest question number of the exam. */
  questions?: number;
};

/** A published prior exam taken as a simulado, graded by its own answer key. */
export async function createPriorMock(userId: string, options: PriorMockOptions): Promise<CreateMockResult> {
  const supabase = await createClient();
  const [{ data: mine }, { data: exam }] = await Promise.all([
    supabase.from("user_exams").select("id").eq("id", options.userExamId).eq("user_id", userId).maybeSingle(),
    supabase
      .from("prior_exams")
      .select("id, year, organization, role, format, status, hidden, banca:bancas ( name )")
      .eq("id", options.priorExamId)
      .maybeSingle(),
  ]);
  if (!mine) return { error: "Escolha um dos seus concursos." };
  const prior = exam as unknown as { id: string; year: number; organization: string; role: string; format: QuestionFormat; status: string; hidden: boolean; banca: { name: string } | null } | null;
  if (!prior || prior.status !== "published" || prior.hidden) return { error: "Esta prova não está disponível no banco." };

  const { data: rows, error } = await supabase.from("questions").select("id, number, hidden").eq("prior_exam_id", prior.id).order("number");
  if (error) return { error: "Não foi possível ler as questões da prova. Tente de novo." };
  const questions = (rows ?? []).filter((q) => !q.hidden);

  const penalty = options.penalty ?? defaultPenalty(prior.format);
  const rules: MockRules = { blocks: [{ name: "Prova", weight: 1, penalty, minScore: null, format: prior.format }], minTotal: null };
  const title = `${sourceLine({ banca: prior.banca?.name, year: prior.year })} · ${prior.organization}`;

  if (options.mode === "questions") {
    if (!questions.length) return { error: "Esta prova não tem questões no banco. Faça pela folha de respostas, ao lado do PDF." };
    const created = await insertMock(
      supabase,
      { user_exam_id: options.userExamId, kind: "prior", title, rules, duration_minutes: clampDuration(options.durationMinutes), prior_exam_id: prior.id },
      questions.map((q, i) => ({ position: i + 1, block: 0, question_id: q.id })),
    );
    return "error" in created ? created : { id: created.id, shortages: [] };
  }

  const highest = questions.reduce((max, q) => Math.max(max, q.number ?? 0), 0);
  const count = Math.floor(options.questions ?? highest);
  if (!(count >= 1 && count <= 500)) return { error: "Informe quantas questões a prova tem (de 1 a 500)." };
  const created = await insertMock(
    supabase,
    {
      user_exam_id: options.userExamId,
      kind: "sheet",
      title,
      rules,
      duration_minutes: clampDuration(options.durationMinutes),
      prior_exam_id: prior.id,
      sheet_format: prior.format,
    },
    Array.from({ length: count }, (_, i) => ({ position: i + 1, block: 0, question_id: null })),
  );
  return "error" in created ? created : { id: created.id, shortages: [] };
}

export type SheetMockOptions = {
  userExamId: string;
  title?: string;
  /** Already uploaded to the simulados bucket, under the person's folder. */
  path: string;
  questions: number;
  format: QuestionFormat;
  penalty?: number;
  /** Typed or pasted key (parseKey); may come later. */
  key?: string | null;
  durationMinutes: number | null;
};

/** An answer sheet beside the person's own PDF; graded by the key they type (now or after finishing). */
export async function createSheetMock(userId: string, options: SheetMockOptions): Promise<CreateMockResult> {
  if (!options.path.startsWith(`${userId}/`) || !options.path.endsWith(".pdf")) return { error: "Envie o PDF da prova." };
  const count = Math.floor(options.questions);
  if (!(count >= 1 && count <= 500)) return { error: "Informe quantas questões a prova tem (de 1 a 500)." };
  const supabase = await createClient();
  const { data: mine } = await supabase.from("user_exams").select("id").eq("id", options.userExamId).eq("user_id", userId).maybeSingle();
  if (!mine) return { error: "Concurso não encontrado." };
  const key = options.key?.trim() ? parseKey(options.key, count) : null;
  const created = await insertMock(
    supabase,
    {
      user_exam_id: options.userExamId,
      kind: "sheet",
      title: options.title?.trim() || "Prova em PDF",
      rules: {
        blocks: [{ name: "Prova", weight: 1, penalty: options.penalty ?? defaultPenalty(options.format), minScore: null, format: options.format }],
        minTotal: null,
      },
      duration_minutes: clampDuration(options.durationMinutes),
      sheet_path: options.path,
      sheet_format: options.format,
      sheet_key: key,
    },
    Array.from({ length: count }, (_, i) => ({ position: i + 1, block: 0, question_id: null })),
  );
  return "error" in created ? created : { id: created.id, shortages: [] };
}
