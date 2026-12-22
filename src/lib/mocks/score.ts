import { z } from "zod";

// Shape of mock_exams.rules and the score of a finished simulado (spec §4.6). Pure: tested in score.test.ts.
//
// Per block: each correct answer adds the block's weight; each wrong one takes away penalty × weight (Cebraspe:
// penalty 1, "um errado anula um certo"); blank adds nothing. An annulled question counts as correct for everyone,
// as the bancas do. A question whose official answer is unknown (answer sheet without a key) is left out and
// reported as "sem gabarito".

export const mockBlockSchema = z.object({
  name: z.string().trim().min(1).max(80),
  weight: z.number().min(0).max(100),
  penalty: z.number().min(0).max(10),
  minScore: z.number().min(0).nullable().default(null),
  format: z.enum(["multiple_choice", "true_false"]),
});

export const mockRulesSchema = z.object({
  blocks: z.array(mockBlockSchema).min(1).max(30),
  minTotal: z.number().min(0).nullable().default(null),
});

export type MockBlock = z.infer<typeof mockBlockSchema>;
export type MockRules = z.infer<typeof mockRulesSchema>;

export const FALLBACK_RULES: MockRules = {
  blocks: [{ name: "Prova", weight: 1, penalty: 0, minScore: null, format: "multiple_choice" }],
  minTotal: null,
};

export function readMockRules(value: unknown): MockRules {
  const parsed = mockRulesSchema.safeParse(value);
  return parsed.success ? parsed.data : FALLBACK_RULES;
}

export type ScoredItem = {
  block: number;
  choice: string | null;
  /** Official answer; null when annulled or unknown. */
  answer: string | null;
  annulled: boolean;
};

export type BlockScore = {
  name: string;
  questions: number;
  correct: number;
  wrong: number;
  blank: number;
  annulled: number;
  /** Official answer unknown: not scored. */
  unknown: number;
  score: number;
  max: number;
  minScore: number | null;
  /** null when the block has no minimum. */
  passed: boolean | null;
};

export type MockScore = {
  blocks: BlockScore[];
  correct: number;
  wrong: number;
  blank: number;
  annulled: number;
  unknown: number;
  score: number;
  max: number;
  minTotal: number | null;
  /** Every block minimum and the total minimum met; null when there is no minimum at all. */
  passed: boolean | null;
};

const round = (value: number) => Math.round(value * 100) / 100;

export function scoreMock(rules: MockRules, items: ScoredItem[]): MockScore {
  const blocks: BlockScore[] = rules.blocks.map((block) => ({
    name: block.name,
    questions: 0,
    correct: 0,
    wrong: 0,
    blank: 0,
    annulled: 0,
    unknown: 0,
    score: 0,
    max: 0,
    minScore: block.minScore,
    passed: null,
  }));

  for (const item of items) {
    const index = item.block >= 0 && item.block < blocks.length ? item.block : 0;
    const rule = rules.blocks[index];
    const block = blocks[index];
    block.questions++;
    if (item.annulled) {
      block.annulled++;
      block.score += rule.weight;
      block.max += rule.weight;
    } else if (!item.answer) {
      block.unknown++;
    } else {
      block.max += rule.weight;
      if (!item.choice) block.blank++;
      else if (item.choice === item.answer) {
        block.correct++;
        block.score += rule.weight;
      } else {
        block.wrong++;
        block.score -= rule.penalty * rule.weight;
      }
    }
  }

  for (const block of blocks) {
    block.score = round(block.score);
    block.max = round(block.max);
    block.passed = block.minScore === null ? null : block.score >= block.minScore;
  }

  const sum = (key: "correct" | "wrong" | "blank" | "annulled" | "unknown" | "score" | "max") =>
    round(blocks.reduce((total, block) => total + block[key], 0));
  const score = sum("score");
  const checks = [...blocks.map((block) => block.passed), rules.minTotal === null ? null : score >= rules.minTotal].filter(
    (value): value is boolean => value !== null,
  );

  return {
    blocks,
    correct: sum("correct"),
    wrong: sum("wrong"),
    blank: sum("blank"),
    annulled: sum("annulled"),
    unknown: sum("unknown"),
    score,
    max: sum("max"),
    minTotal: rules.minTotal,
    passed: checks.length === 0 ? null : checks.every(Boolean),
  };
}

/**
 * Splits `total` questions among subjects in proportion to their weights (the banca profile's incidence, or the
 * number of edital topics), by largest remainder. Subjects with weight 0 get nothing unless all are 0.
 */
export function allocate(total: number, weights: { key: string; weight: number }[]): Map<string, number> {
  const result = new Map<string, number>();
  if (total <= 0 || weights.length === 0) return result;
  const positive = weights.filter((w) => w.weight > 0);
  const pool = positive.length ? positive : weights.map((w) => ({ ...w, weight: 1 }));
  const sum = pool.reduce((s, w) => s + w.weight, 0);
  const exact = pool.map((w) => ({ key: w.key, value: (total * w.weight) / sum }));
  let given = 0;
  for (const e of exact) {
    const n = Math.floor(e.value);
    result.set(e.key, n);
    given += n;
  }
  const byRemainder = [...exact].sort((a, b) => b.value - Math.floor(b.value) - (a.value - Math.floor(a.value)) || a.key.localeCompare(b.key));
  for (let i = 0; given < total; i = (i + 1) % byRemainder.length) {
    result.set(byRemainder[i].key, (result.get(byRemainder[i].key) ?? 0) + 1);
    given++;
  }
  return result;
}

/** Parses a typed key: "CEECX…", "A B C", or numbered lines ("1 C", "2-E", "3) A"). X or * = annulled. */
export function parseKey(text: string, count: number): string[] {
  const key = Array.from({ length: count }, () => "");
  const cleaned = text.toUpperCase().replace(/ANULADA/g, "X");
  const numbered = [...cleaned.matchAll(/(\d{1,3})\s*[-–.):]?\s*([A-EX*])\b/g)];
  if (numbered.length > 0) {
    for (const [, number, letter] of numbered) {
      const position = Number(number);
      if (position >= 1 && position <= count) key[position - 1] = letter === "*" ? "X" : letter;
    }
    return key;
  }
  const letters = cleaned.replace(/[^A-EX*]/g, "").split("");
  letters.slice(0, count).forEach((letter, i) => (key[i] = letter === "*" ? "X" : letter));
  return key;
}
