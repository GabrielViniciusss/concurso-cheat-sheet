import { describe, expect, it } from "vitest";
import { allocate, parseKey, scoreMock, type MockRules, type ScoredItem } from "./score";

const item = (block: number, choice: string | null, answer: string | null, annulled = false): ScoredItem => ({ block, choice, answer, annulled });

describe("scoreMock", () => {
  it("scores without penalty: correct × weight, wrong and blank add nothing", () => {
    const rules: MockRules = {
      blocks: [
        { name: "Básicos", weight: 1, penalty: 0, minScore: 3, format: "multiple_choice" },
        { name: "Específicos", weight: 2, penalty: 0, minScore: null, format: "multiple_choice" },
      ],
      minTotal: 8,
    };
    const items = [item(0, "A", "A"), item(0, "B", "A"), item(0, null, "C"), item(0, "D", "D"), item(1, "E", "E"), item(1, "E", "E"), item(1, "A", "B")];
    const result = scoreMock(rules, items);
    expect(result.blocks[0]).toMatchObject({ questions: 4, correct: 2, wrong: 1, blank: 1, score: 2, max: 4, passed: false });
    expect(result.blocks[1]).toMatchObject({ correct: 2, wrong: 1, score: 4, max: 6, passed: null });
    expect(result).toMatchObject({ score: 6, max: 10, passed: false });
  });

  it("applies the penalty (Cebraspe: one wrong cancels one right) and can go below zero", () => {
    const rules: MockRules = { blocks: [{ name: "Prova", weight: 1, penalty: 1, minScore: null, format: "true_false" }], minTotal: 1 };
    const good = scoreMock(rules, [item(0, "C", "C"), item(0, "C", "C"), item(0, "E", "C"), item(0, null, "E")]);
    expect(good).toMatchObject({ correct: 2, wrong: 1, blank: 1, score: 1, max: 4, passed: true });
    const bad = scoreMock(rules, [item(0, "C", "E"), item(0, "C", "E"), item(0, "E", "E")]);
    expect(bad.score).toBe(-1);
    expect(bad.passed).toBe(false);
  });

  it("weights the penalty by the block weight", () => {
    const rules: MockRules = { blocks: [{ name: "P", weight: 2, penalty: 0.25, minScore: null, format: "multiple_choice" }], minTotal: null };
    expect(scoreMock(rules, [item(0, "A", "A"), item(0, "B", "A")]).score).toBe(1.5);
  });

  it("counts annulled as correct for everyone and leaves unknown keys out", () => {
    const rules: MockRules = { blocks: [{ name: "P", weight: 1, penalty: 1, minScore: null, format: "true_false" }], minTotal: null };
    const result = scoreMock(rules, [item(0, "E", null, true), item(0, null, null, true), item(0, "C", null), item(0, "C", "C")]);
    expect(result).toMatchObject({ annulled: 2, unknown: 1, correct: 1, score: 3, max: 3, passed: null });
  });
});

describe("allocate", () => {
  it("splits in proportion, by largest remainder, summing to the total", () => {
    const result = allocate(10, [
      { key: "Português", weight: 5 },
      { key: "Direito", weight: 3 },
      { key: "Informática", weight: 2 },
    ]);
    expect(Object.fromEntries(result)).toEqual({ Português: 5, Direito: 3, Informática: 2 });
    const odd = allocate(7, [
      { key: "a", weight: 1 },
      { key: "b", weight: 1 },
      { key: "c", weight: 1 },
    ]);
    expect([...odd.values()].reduce((s, n) => s + n, 0)).toBe(7);
  });

  it("gives nothing to weight 0 unless every weight is 0", () => {
    expect(Object.fromEntries(allocate(4, [{ key: "a", weight: 0 }, { key: "b", weight: 2 }]))).toEqual({ b: 4 });
    expect([...allocate(4, [{ key: "a", weight: 0 }, { key: "b", weight: 0 }]).values()]).toEqual([2, 2]);
  });
});

describe("parseKey", () => {
  it("reads a run of letters, numbered lines and annulled marks", () => {
    expect(parseKey("C E e c x", 6)).toEqual(["C", "E", "E", "C", "X", ""]);
    expect(parseKey("1 - A\n2) B\n3: anulada\n10 D", 4)).toEqual(["A", "B", "X", ""]);
  });
});
