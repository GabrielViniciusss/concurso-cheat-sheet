import { describe, expect, it } from "vitest";
import { countdownLabel, daysBetween, todayIn } from "@/lib/dates";
import { examRulesSchema, readRules, rulesSummary } from "./rules";
import { diffTopics, groupTopics, splitTopicLines } from "./topics";

describe("exam rules", () => {
  it("accept a Cebraspe-style block with penalty and coerce form strings", () => {
    const rules = examRulesSchema.parse({
      blocks: [{ name: "Conhecimentos básicos", questions: "50", weight: "1", format: "true_false", penalty: "1", minScore: "" }],
      minTotal: "60",
      durationMinutes: "240",
    });
    expect(rules.blocks[0]).toEqual({
      name: "Conhecimentos básicos",
      questions: 50,
      weight: 1,
      format: "true_false",
      penalty: 1,
      minScore: null,
    });
    expect(rulesSummary(rules)).toMatchObject({ questions: 50, maxScore: 50, hasPenalty: true });
  });

  it("reject invalid numbers with messages in Portuguese", () => {
    const result = examRulesSchema.safeParse({ blocks: [{ name: "", questions: 0, weight: -1, format: "multiple_choice", penalty: 0 }] });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toContain("Dê um nome ao bloco.");
  });

  it("fall back to empty rules when stored data is broken", () => {
    expect(readRules({ blocks: "x" }).blocks).toEqual([]);
    expect(readRules(null).blocks).toEqual([]);
  });
});

describe("topics", () => {
  it("split one topic per line, dropping list markers", () => {
    expect(splitTopicLines("- SQL\n\n2. Normalização\n•   Índices  e  planos ")).toEqual(["SQL", "Normalização", "Índices e planos"]);
  });

  it("keep ids of unchanged topics, insert new ones and remove the missing", () => {
    const existing = [
      { id: "a", discipline: "BD", text: "SQL", position: 0 },
      { id: "b", discipline: "BD", text: "NoSQL", position: 1 },
    ];
    const diff = diffTopics(existing, [{ discipline: "BD", texts: ["Índices", "SQL", "sql"] }]);
    expect(diff.insert).toEqual([{ discipline: "BD", text: "Índices", position: 0 }]);
    expect(diff.update).toEqual([{ id: "a", discipline: "BD", text: "SQL", position: 1 }]);
    expect(diff.remove).toEqual(["b"]);
    expect(diff.total).toBe(2);
  });

  it("group by discipline in first-seen order", () => {
    const groups = groupTopics([
      { discipline: "A", text: "1" },
      { discipline: "B", text: "2" },
      { discipline: "A", text: "3" },
    ]);
    expect(groups.map((group) => [group.discipline, group.topics.length])).toEqual([
      ["A", 2],
      ["B", 1],
    ]);
  });
});

describe("dates", () => {
  it("compute today in the user's time zone", () => {
    const lateNightUtc = new Date("2026-12-22T02:30:00Z");
    expect(todayIn("America/Recife", lateNightUtc)).toBe("2026-12-21");
    expect(todayIn("UTC", lateNightUtc)).toBe("2026-12-22");
  });

  it("count calendar days and label them", () => {
    expect(daysBetween("2026-12-21", "2027-01-10")).toBe(20);
    expect(countdownLabel(0)).toBe("é hoje");
    expect(countdownLabel(20)).toBe("faltam 20 dias");
    expect(countdownLabel(-3)).toBe("foi há 3 dias");
  });
});
