import { describe, expect, it } from "vitest";
import { adjustMessage, bySubject, coverage, MIN_SAMPLE, weakPoints, weekly, type AnswerFact } from "./model";

const ADM = { id: "adm", name: "Direito Administrativo" };
const PORT = { id: "port", name: "Língua Portuguesa" };

function facts(n: number, right: number, base: Partial<AnswerFact>, answeredAt = "2026-12-21T15:00:00Z"): AnswerFact[] {
  return Array.from({ length: n }, (_, i) => ({
    correct: i < right,
    answeredAt,
    subjectId: null,
    subjectName: null,
    topicId: null,
    topicName: null,
    ...base,
  }));
}

describe("bySubject", () => {
  const rows = [
    ...facts(12, 4, { subjectId: "adm", subjectName: ADM.name, topicId: "atos", topicName: "Atos administrativos" }),
    ...facts(3, 3, { subjectId: "adm", subjectName: ADM.name }),
    ...facts(5, 2, { subjectId: "mat", subjectName: "Matemática" }),
    ...facts(1, 1, {}),
  ];
  const result = bySubject(rows, [ADM, PORT]);

  it("keeps the edital order, with subjects never practiced", () => {
    expect(result.subjects.map((s) => s.id)).toEqual(["adm", "port"]);
    expect(result.subjects[1]).toMatchObject({ answered: 0, rate: null, small: true });
  });

  it("counts per subject and per assunto, flagging small samples", () => {
    const adm = result.subjects[0];
    expect(adm).toMatchObject({ answered: 15, correct: 7, small: false });
    expect(adm.topics[0]).toMatchObject({ id: "atos", answered: 12, correct: 4, small: false });
    expect(adm.topics[1]).toMatchObject({ id: null, name: "Sem assunto", answered: 3, small: true });
  });

  it("puts what is outside the edital in one bucket", () => {
    expect(result.other).toMatchObject({ answered: 6, correct: 3 });
    expect(result.other.names).toEqual(["Matemática", "Sem matéria"]);
    expect(result.total).toMatchObject({ answered: 21, correct: 10 });
  });
});

describe("weekly", () => {
  it("groups by Monday-to-Sunday weeks in the person's time zone, empty weeks included", () => {
    const rows = [
      // Sunday 23:30 in São Paulo is already Monday in UTC: still the previous week.
      ...facts(2, 1, {}, "2026-12-21T02:30:00Z"),
      ...facts(3, 3, {}, "2026-12-22T12:00:00Z"),
      ...facts(1, 0, {}, "2025-01-01T12:00:00Z"),
    ];
    const weeks = weekly(rows, "2026-12-22", "America/Sao_Paulo", 3);
    expect(weeks.map((w) => w.start)).toEqual(["2026-12-07", "2026-12-14", "2026-12-21"]);
    expect(weeks.map((w) => w.answered)).toEqual([0, 2, 3]);
    expect(weeks[2].rate).toBe(1);
    expect(weeks[0].rate).toBeNull();
  });
});

describe("coverage", () => {
  it("counts each dimension and lists topics with nothing at all", () => {
    const result = coverage([
      { id: "1", discipline: "A", text: "um", hasMaterial: true, blockDone: false, answered: null },
      { id: "2", discipline: "A", text: "dois", hasMaterial: false, blockDone: true, answered: false },
      { id: "3", discipline: "B", text: "três", hasMaterial: false, blockDone: false, answered: true },
      { id: "4", discipline: "B", text: "quatro", hasMaterial: false, blockDone: false, answered: false },
    ]);
    expect(result.material).toEqual({ count: 1, share: 0.25 });
    expect(result.blocks.count).toBe(1);
    expect(result.questions).toEqual({ count: 1, share: 1 / 3, linkable: 3 });
    expect(result.uncovered.map((t) => t.id)).toEqual(["4"]);
  });

  it("has no percentages for an empty edital", () => {
    expect(coverage([]).material.share).toBeNull();
  });
});

describe("weakPoints", () => {
  const rows = [
    ...facts(12, 4, { subjectId: "adm", subjectName: ADM.name, topicId: "atos", topicName: "Atos" }),
    ...facts(MIN_SAMPLE, 9, { subjectId: "adm", subjectName: ADM.name, topicId: "poderes", topicName: "Poderes" }),
    ...facts(MIN_SAMPLE + 2, 6, { subjectId: "port", subjectName: PORT.name }),
    ...facts(4, 0, { subjectId: "const", subjectName: "Constitucional", topicId: "x", topicName: "X" }),
  ];
  const { subjects } = bySubject(rows, [ADM, PORT, { id: "const", name: "Constitucional" }]);

  it("lists low assuntos first, then subjects not yet represented, never a small sample by rate alone", () => {
    const points = weakPoints(subjects, new Map());
    expect(points.map((p) => [p.subjectId, p.topicId])).toEqual([
      ["adm", "atos"],
      ["port", null],
    ]);
  });

  it("adds a subject with many pending errors even with few answers", () => {
    const points = weakPoints(subjects, new Map([["const", 6]]));
    expect(points.find((p) => p.subjectId === "const")).toMatchObject({ topicId: null, rate: null, pending: 6 });
  });

  it("respects the limit", () => {
    expect(weakPoints(subjects, new Map([["const", 6]]), 1)).toHaveLength(1);
  });

  it("writes the chat message from the weak points", () => {
    const text = adjustMessage(weakPoints(subjects, new Map([["adm", 3]])));
    expect(text).toContain("Direito Administrativo › Atos: 33% de acerto em 12 questões, 3 erros pendentes no caderno");
    expect(text).toContain("Proponha um ajuste no cronograma");
  });
});
