import { describe, expect, it } from "vitest";
import { AI_DIVERGENCE_FLAG } from "./ai-classify";
import { DOUBTS, applyClassified, inView, isView, unclassifiedCount } from "./conference";

describe("conference views", () => {
  it("filters by doubt, missing answer and missing matéria", () => {
    expect(DOUBTS).toContain(AI_DIVERGENCE_FLAG);
    const q = { flags: ["short", "answer"], subject: null };
    expect(inView(q, "todas")).toBe(true);
    expect(inView(q, "conferir")).toBe(true);
    expect(inView(q, "sem-gabarito")).toBe(true);
    expect(inView(q, "sem-materia")).toBe(true);
    expect(inView({ flags: ["answer"], subject: { id: "s" } }, "conferir")).toBe(false);
    expect(inView({ flags: [], subject: { id: "s" } }, "sem-materia")).toBe(false);
    expect(isView("conferir")).toBe(true);
    expect(isView("outra")).toBe(false);
  });
});

describe("batch classification on the client", () => {
  const values = {
    q1: { subject: null, topic: null, difficulty: null },
    q2: { subject: "Economia", topic: "Inflação", difficulty: 2 },
  };

  it("replaces the rows the action returned and ignores questions not on the page", () => {
    const next = applyClassified(values, [
      { id: "q1", subject: "Direito Civil", topic: null, difficulty: 1 },
      { id: "other", subject: "X", topic: null, difficulty: null },
    ]);
    expect(next).toEqual({ q1: { subject: "Direito Civil", topic: null, difficulty: 1 }, q2: values.q2 });
    expect(values.q1.subject).toBeNull();
  });

  it("counts the questions still without matéria", () => {
    expect(unclassifiedCount(values)).toBe(1);
    expect(unclassifiedCount(applyClassified(values, [{ id: "q1", subject: "Direito Civil", topic: null, difficulty: null }]))).toBe(0);
  });
});
