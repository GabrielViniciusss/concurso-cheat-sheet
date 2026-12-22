import type { RuleBlock } from "@/lib/exams/rules";
import { fold } from "@/lib/questions/profile";
import { allocate, type MockRules } from "./score";

// How a bank simulado is put together (spec §4.6), without the database: which edital disciplines feed each rule
// block, how many questions each gets, which questions are picked and the rules stored with the simulado.
// Pure: tested in build.test.ts; the server part is create.ts.

export type QuestionFormat = "multiple_choice" | "true_false";

export type MockSize = { kind: "full" } | { kind: "reduced"; questions: number };

/** Below this many questions a reduced simulado makes little sense; above the rules, it is the full one. */
export const MIN_MOCK_QUESTIONS = 5;
export const MAX_MOCK_QUESTIONS = 500;

const normalize = (text: string) =>
  fold(text)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/**
 * The disciplines each rule block starts with in the form: everything when there is one block; with several, the
 * ones whose name matches the block's (accents and case ignored, or one name inside the other). Blocks like
 * "Conhecimentos Básicos" match nothing and wait for the person to choose.
 */
export function defaultDisciplines(blockNames: string[], disciplines: string[]): string[][] {
  if (blockNames.length <= 1) return blockNames.map(() => [...disciplines]);
  return blockNames.map((name) => {
    const block = normalize(name);
    return disciplines.filter((discipline) => {
      const d = normalize(discipline);
      if (!d || !block) return false;
      return d === block || (d.length >= 4 && ` ${block} `.includes(` ${d} `)) || (block.length >= 4 && ` ${d} `.includes(` ${block} `));
    });
  });
}

/** Questions per block: the rule counts, or a reduced total split among the blocks in the same proportion. */
export function blockCounts(blocks: Pick<RuleBlock, "questions">[], size: MockSize): number[] {
  if (size.kind === "full") return blocks.map((b) => b.questions);
  const full = blocks.reduce((sum, b) => sum + b.questions, 0);
  const total = Math.max(0, Math.min(Math.floor(size.questions), full));
  const split = allocate(
    total,
    blocks.map((b, i) => ({ key: String(i).padStart(2, "0"), weight: b.questions })),
  );
  return blocks.map((_, i) => split.get(String(i).padStart(2, "0")) ?? 0);
}

/** The edital's time, in proportion to the questions actually asked; null when the edital gives none. */
export function scaledDuration(ruleMinutes: number | null, fullQuestions: number, questions: number): number | null {
  if (ruleMinutes === null || fullQuestions <= 0) return ruleMinutes;
  if (questions >= fullQuestions) return ruleMinutes;
  return Math.min(1440, Math.max(1, Math.round((ruleMinutes * questions) / fullQuestions)));
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Rules stored with the simulado. Minimums shrink in proportion to the points actually in the simulado (a reduced
 * size, or a bank that had fewer questions than asked), so "passed" keeps meaning the same share of the exam.
 */
export function mockRulesFor(blocks: RuleBlock[], counts: number[], minTotal: number | null): MockRules {
  const fullMax = blocks.reduce((sum, b) => sum + b.questions * b.weight, 0);
  const actualMax = blocks.reduce((sum, b, i) => sum + (counts[i] ?? 0) * b.weight, 0);
  return {
    blocks: blocks.map((b, i) => ({
      name: b.name,
      weight: b.weight,
      penalty: b.penalty,
      format: b.format,
      minScore: b.minScore === null ? null : b.questions > 0 ? round2((b.minScore * (counts[i] ?? 0)) / b.questions) : b.minScore,
    })),
    minTotal: minTotal === null ? null : fullMax > 0 ? round2((minTotal * actualMax) / fullMax) : minTotal,
  };
}

export type DisciplineInfo = { name: string; subjectIds: string[]; topics: number };

/**
 * Weight of each discipline of a block: the banca's incidence (share of its questions in the matéria) when the
 * profile covers any of them, otherwise the number of edital topics.
 */
export function disciplineWeights(disciplines: DisciplineInfo[], shares: Map<string, number> | null): { key: string; weight: number }[] {
  const byShare = disciplines.map((d) => ({ key: d.name, weight: d.subjectIds.reduce((sum, id) => sum + (shares?.get(id) ?? 0), 0) }));
  if (byShare.some((w) => w.weight > 0)) return byShare;
  return disciplines.map((d) => ({ key: d.name, weight: d.topics }));
}

export type Candidate = {
  id: string;
  subjectId: string | null;
  /** From the concurso's banca (the prior exam's, or the style banca of an inédita). */
  bancaMatch: boolean;
  /** The person already answered it at least once. */
  answered: boolean;
  examId: string | null;
  number: number | null;
};

/** How many questions each discipline of the block gets; empty subjectIds = any matéria. */
export type DisciplinePlan = { name: string; subjectIds: string[]; count: number };

export type BlockPick = {
  ids: string[];
  /** Disciplines that had fewer questions than planned (the block filled from its other disciplines). */
  short: { name: string; missing: number }[];
  /** Questions the whole block still lacks. */
  missing: number;
};

// 0 is best: the concurso's banca first, then questions never answered; random among equals.
const rank = (c: Candidate) => (c.bancaMatch ? 0 : 2) + (c.answered ? 1 : 0);

function shuffled<T>(items: T[], random: () => number) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Picks the block's questions: per discipline, the best-ranked ones; a discipline short of questions is made up
 * from the block's other disciplines. Never a question in `used` (already in another block), which it extends.
 * The result is ordered as a real exam: discipline by discipline, then by exam and number (shared base texts stay
 * together).
 */
export function pickBlock(candidates: Candidate[], plan: DisciplinePlan[], used: Set<string>, random: () => number = Math.random): BlockPick {
  const ordered = shuffled(candidates, random).sort((a, b) => rank(a) - rank(b));
  const disciplineOf = (c: Candidate) => plan.findIndex((p) => p.subjectIds.length === 0 || (c.subjectId !== null && p.subjectIds.includes(c.subjectId)));
  const picked: { candidate: Candidate; discipline: number }[] = [];
  const short: BlockPick["short"] = [];

  const take = (accept: (c: Candidate) => boolean, count: number, discipline: number | null) => {
    let taken = 0;
    for (const c of ordered) {
      if (taken >= count) break;
      if (used.has(c.id) || !accept(c)) continue;
      used.add(c.id);
      picked.push({ candidate: c, discipline: discipline ?? disciplineOf(c) });
      taken++;
    }
    return taken;
  };

  plan.forEach((p, index) => {
    if (p.count <= 0) return;
    const taken = take((c) => p.subjectIds.length === 0 || (c.subjectId !== null && p.subjectIds.includes(c.subjectId)), p.count, index);
    if (taken < p.count) short.push({ name: p.name, missing: p.count - taken });
  });

  const wanted = plan.reduce((sum, p) => sum + Math.max(0, p.count), 0);
  const gap = wanted - picked.length;
  if (gap > 0) take((c) => disciplineOf(c) >= 0, gap, null);

  picked.sort(
    (a, b) =>
      a.discipline - b.discipline ||
      (a.candidate.examId ?? "~").localeCompare(b.candidate.examId ?? "~") ||
      (a.candidate.number ?? 0) - (b.candidate.number ?? 0) ||
      a.candidate.id.localeCompare(b.candidate.id),
  );
  return { ids: picked.map((p) => p.candidate.id), short, missing: wanted - picked.length };
}

/** The default title of a bank simulado. */
export function bankMockTitle(size: MockSize, total: number, withRules: boolean) {
  if (!withRules) return `Simulado de ${total} ${total === 1 ? "questão" : "questões"}`;
  return size.kind === "full" ? "Simulado completo" : `Simulado reduzido (${total} ${total === 1 ? "questão" : "questões"})`;
}

/** Penalty a format usually has: Cebraspe's certo/errado takes one right answer per wrong one. */
export const defaultPenalty = (format: QuestionFormat) => (format === "true_false" ? 1 : 0);

/** "3,0,5" in the URL after creating: questions each block lacked. */
export function encodeShortages(missing: number[]) {
  return missing.some((m) => m > 0) ? missing.join(",") : null;
}

export function decodeShortages(value: string | undefined | null): number[] {
  if (!value || !/^\d{1,3}(,\d{1,3}){0,29}$/.test(value)) return [];
  return value.split(",").map(Number);
}
