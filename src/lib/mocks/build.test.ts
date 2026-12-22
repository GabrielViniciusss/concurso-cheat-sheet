import { describe, expect, it } from "vitest";
import type { RuleBlock } from "@/lib/exams/rules";
import {
  bankMockTitle,
  blockCounts,
  decodeShortages,
  defaultDisciplines,
  disciplineWeights,
  encodeShortages,
  mockRulesFor,
  pickBlock,
  scaledDuration,
  type Candidate,
} from "./build";
import { keyToText, mockState } from "./model";
import { allocate, parseKey } from "./score";

const block = (name: string, questions: number, extra: Partial<RuleBlock> = {}): RuleBlock => ({
  name,
  questions,
  weight: 1,
  format: "true_false",
  penalty: 1,
  minScore: null,
  ...extra,
});

function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

describe("defaultDisciplines", () => {
  const disciplines = ["Língua Portuguesa", "Direito Constitucional", "Direito Administrativo", "Informática"];

  it("puts every discipline in a single block", () => {
    expect(defaultDisciplines(["Prova objetiva"], disciplines)).toEqual([disciplines]);
  });

  it("matches blocks by name, ignoring accents and case, and leaves the rest empty", () => {
    expect(defaultDisciplines(["LINGUA PORTUGUESA", "Conhecimentos Específicos", "Noções de Informática"], disciplines)).toEqual([
      ["Língua Portuguesa"],
      [],
      ["Informática"],
    ]);
  });

  it("does not match a word inside another word", () => {
    expect(defaultDisciplines(["Direitos Humanos", "Outra"], ["Direito"])).toEqual([[], []]);
  });
});

describe("blockCounts and scaledDuration", () => {
  const blocks = [block("Básicos", 50), block("Específicos", 70)];

  it("keeps the rule counts for the full exam", () => {
    expect(blockCounts(blocks, { kind: "full" })).toEqual([50, 70]);
  });

  it("splits a reduced total in the rules' proportion", () => {
    expect(blockCounts(blocks, { kind: "reduced", questions: 24 })).toEqual([10, 14]);
    expect(blockCounts(blocks, { kind: "reduced", questions: 25 }).reduce((a, b) => a + b)).toBe(25);
  });

  it("never asks more than the full exam", () => {
    expect(blockCounts(blocks, { kind: "reduced", questions: 999 })).toEqual([50, 70]);
  });

  it("scales the time with the size", () => {
    expect(scaledDuration(240, 120, 120)).toBe(240);
    expect(scaledDuration(240, 120, 30)).toBe(60);
    expect(scaledDuration(240, 120, 1)).toBe(2);
    expect(scaledDuration(null, 120, 30)).toBeNull();
  });
});

describe("mockRulesFor", () => {
  it("scales the minimums to the points actually in the simulado", () => {
    const rules = mockRulesFor([block("A", 50, { minScore: 10 }), block("B", 70, { minScore: 20, weight: 2 })], [10, 14], 60);
    expect(rules.blocks.map((b) => b.minScore)).toEqual([2, 4]);
    // Full max 50 + 140 = 190; actual 10 + 28 = 38: a fifth.
    expect(rules.minTotal).toBe(12);
    expect(rules.blocks[1]).toMatchObject({ name: "B", weight: 2, penalty: 1, format: "true_false" });
  });

  it("keeps no minimum as no minimum", () => {
    const rules = mockRulesFor([block("A", 10)], [10], null);
    expect(rules).toEqual({ blocks: [{ name: "A", weight: 1, penalty: 1, minScore: null, format: "true_false" }], minTotal: null });
  });
});

describe("disciplineWeights", () => {
  const infos = [
    { name: "Português", subjectIds: ["pt"], topics: 10 },
    { name: "Direito", subjectIds: ["dir"], topics: 30 },
  ];

  it("uses the banca's incidence when it covers the block", () => {
    expect(disciplineWeights(infos, new Map([["pt", 0.6], ["dir", 0.1]]))).toEqual([
      { key: "Português", weight: 0.6 },
      { key: "Direito", weight: 0.1 },
    ]);
  });

  it("falls back to the number of edital topics", () => {
    expect(disciplineWeights(infos, null)).toEqual([
      { key: "Português", weight: 10 },
      { key: "Direito", weight: 30 },
    ]);
    expect(disciplineWeights(infos, new Map([["other", 1]]))[1].weight).toBe(30);
    expect(allocate(8, disciplineWeights(infos, null))).toEqual(new Map([["Português", 2], ["Direito", 6]]));
  });
});

describe("pickBlock", () => {
  const candidate = (id: string, subjectId: string, extra: Partial<Candidate> = {}): Candidate => ({
    id,
    subjectId,
    bancaMatch: false,
    answered: false,
    examId: null,
    number: null,
    ...extra,
  });

  it("prefers the concurso's banca, then questions never answered", () => {
    const candidates = [
      candidate("other-new", "pt"),
      candidate("banca-old", "pt", { bancaMatch: true, answered: true }),
      candidate("banca-new", "pt", { bancaMatch: true }),
      candidate("other-old", "pt", { answered: true }),
    ];
    for (let seed = 1; seed < 20; seed++) {
      const result = pickBlock(candidates, [{ name: "Português", subjectIds: ["pt"], count: 2 }], new Set(), seeded(seed));
      expect(new Set(result.ids)).toEqual(new Set(["banca-new", "banca-old"]));
      const third = pickBlock(candidates, [{ name: "Português", subjectIds: ["pt"], count: 3 }], new Set(), seeded(seed));
      expect(third.ids).toContain("other-new");
    }
  });

  it("follows the allocation per discipline and fills a short one from the block", () => {
    const candidates = [candidate("p1", "pt"), candidate("d1", "dir"), candidate("d2", "dir"), candidate("d3", "dir")];
    const result = pickBlock(
      candidates,
      [
        { name: "Português", subjectIds: ["pt"], count: 2 },
        { name: "Direito", subjectIds: ["dir"], count: 1 },
      ],
      new Set(),
      seeded(3),
    );
    expect(result.ids).toHaveLength(3);
    expect(result.ids[0]).toBe("p1");
    expect(result.short).toEqual([{ name: "Português", missing: 1 }]);
    expect(result.missing).toBe(0);
  });

  it("never repeats a question across blocks and reports what is missing", () => {
    const used = new Set<string>();
    const candidates = [candidate("a", "pt"), candidate("b", "pt")];
    const first = pickBlock(candidates, [{ name: "Português", subjectIds: ["pt"], count: 1 }], used, seeded(5));
    const second = pickBlock(candidates, [{ name: "Português", subjectIds: ["pt"], count: 3 }], used, seeded(5));
    expect(first.ids).toHaveLength(1);
    expect(second.ids).toHaveLength(1);
    expect(second.ids[0]).not.toBe(first.ids[0]);
    expect(second.missing).toBe(2);
  });

  it("keeps out matérias of other blocks and orders by discipline, exam and number", () => {
    const candidates = [
      candidate("d-9", "dir", { examId: "e1", number: 9 }),
      candidate("x", "info"),
      candidate("p-3", "pt", { examId: "e1", number: 3 }),
      candidate("d-2", "dir", { examId: "e1", number: 2 }),
    ];
    const result = pickBlock(
      candidates,
      [
        { name: "Português", subjectIds: ["pt"], count: 1 },
        { name: "Direito", subjectIds: ["dir"], count: 3 },
      ],
      new Set(),
      seeded(7),
    );
    expect(result.ids).toEqual(["p-3", "d-2", "d-9"]);
    expect(result.missing).toBe(1);
  });

  it("takes any matéria when the plan has none (edital without content)", () => {
    const result = pickBlock([candidate("a", "pt"), candidate("b", "dir")], [{ name: "Prova", subjectIds: [], count: 2 }], new Set(), seeded(2));
    expect(result.ids).toHaveLength(2);
  });
});

describe("helpers", () => {
  it("round-trips shortages through the URL", () => {
    expect(encodeShortages([0, 0])).toBeNull();
    expect(encodeShortages([3, 0, 5])).toBe("3,0,5");
    expect(decodeShortages("3,0,5")).toEqual([3, 0, 5]);
    expect(decodeShortages("<script>")).toEqual([]);
  });

  it("titles bank simulados", () => {
    expect(bankMockTitle({ kind: "full" }, 120, true)).toBe("Simulado completo");
    expect(bankMockTitle({ kind: "reduced", questions: 30 }, 30, true)).toBe("Simulado reduzido (30 questões)");
    expect(bankMockTitle({ kind: "full" }, 20, false)).toBe("Simulado de 20 questões");
  });

  it("writes a typed key back in a form parseKey reads", () => {
    expect(parseKey(keyToText(["C", "E", "X"]), 3)).toEqual(["C", "E", "X"]);
    expect(parseKey(keyToText(["C", "", "E"]), 3)).toEqual(["C", "", "E"]);
    expect(keyToText(null)).toBe("");
  });

  it("tells the state of a simulado", () => {
    const now = Date.parse("2026-12-22T12:00:00Z");
    expect(mockState({ started_at: null, deadline_at: null, finished_at: null }, now)).toBe("ready");
    expect(mockState({ started_at: "2026-12-22T11:00:00Z", deadline_at: "2026-12-22T13:00:00Z", finished_at: null }, now)).toBe("open");
    expect(mockState({ started_at: "2026-12-22T09:00:00Z", deadline_at: "2026-12-22T11:00:00Z", finished_at: null }, now)).toBe("expired");
    expect(mockState({ started_at: "2026-12-22T09:00:00Z", deadline_at: null, finished_at: null }, now)).toBe("open");
    expect(mockState({ started_at: "2026-12-22T09:00:00Z", deadline_at: null, finished_at: "2026-12-22T10:00:00Z" }, now)).toBe("finished");
  });
});
