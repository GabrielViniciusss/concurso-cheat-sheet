import { describe, expect, it } from "vitest";
import {
  asksToJudge,
  baseLine,
  computeProfile,
  isNegative,
  packSample,
  profileQuestion,
  profileSummary,
  recencyWeight,
  unpackSample,
  wordCount,
  type ProfileQuestion,
  type ProfileSource,
} from "./profile";

const law = { id: "s-law", name: "Direito Administrativo" };
const pt = { id: "s-pt", name: "Língua Portuguesa" };
const acts = { id: "t-acts", name: "Atos administrativos" };
const crase = { id: "t-crase", name: "Crase" };

function q(partial: Partial<ProfileSource>): ProfileQuestion {
  return profileQuestion({
    examId: "e1",
    year: 2025,
    role: "Analista Judiciário",
    format: "true_false",
    statement: "O ato administrativo vinculado pode ser revogado.",
    options: [],
    context: null,
    hasFigure: false,
    subject: law,
    topic: acts,
    ...partial,
  });
}

describe("recencyWeight", () => {
  it("halves every 3 years and never exceeds 1", () => {
    expect(recencyWeight(2026, 2026)).toBe(1);
    expect(recencyWeight(2023, 2026)).toBeCloseTo(0.5);
    expect(recencyWeight(2020, 2026)).toBeCloseTo(0.25);
    expect(recencyWeight(2027, 2026)).toBe(1);
  });
});

describe("style markers", () => {
  it("finds negative commands", () => {
    expect(isNegative("Assinale a opção que NÃO apresenta erro.")).toBe(true);
    expect(isNegative("Todas as alternativas estão corretas, exceto:")).toBe(true);
    expect(isNegative("Assinale a alternativa incorreta.")).toBe(true);
    expect(isNegative("O servidor não pode acumular cargos.")).toBe(false);
    expect(isNegative("Assinale a alternativa correta.")).toBe(false);
  });

  it("finds 'julgue' in the statement or in the base text", () => {
    expect(asksToJudge({ statement: "Julgue o item.", context: null })).toBe(true);
    expect(asksToJudge({ statement: "A frase está correta.", context: "Com base no texto, julgue os itens." })).toBe(true);
    expect(asksToJudge({ statement: "A frase está correta.", context: null })).toBe(false);
  });

  it("counts words, not punctuation", () => {
    expect(wordCount("  Em 2024, o TJ — por decisão — anulou. ")).toBe(7);
  });
});

describe("computeProfile", () => {
  it("weights recent exams more in shares and reports the base", () => {
    const questions = [
      ...Array.from({ length: 4 }, () => q({ examId: "old", year: 2020, subject: pt, topic: crase })),
      ...Array.from({ length: 4 }, () => q({ examId: "new", year: 2026 })),
    ];
    const profile = computeProfile(questions);
    expect(profile.base).toEqual({ questions: 8, exams: 2, fromYear: 2020, toYear: 2026 });
    expect(profile.subjects.map((s) => s.name)).toEqual(["Direito Administrativo", "Língua Portuguesa"]);
    expect(profile.subjects[0].share).toBeCloseTo(0.8);
    expect(profile.subjects[0].count).toBe(4);
    expect(profile.topTopics[0]).toMatchObject({ name: "Atos administrativos", subject: "Direito Administrativo" });
    expect(profile.smallSample).toBe(true);
  });

  it("measures format, length and style", () => {
    const profile = computeProfile([
      q({ examId: "a", format: "true_false", statement: "Julgue: o ato é nulo.", context: "Texto-base." }),
      q({
        examId: "b",
        format: "multiple_choice",
        statement: "Assinale a alternativa INCORRETA sobre os atos administrativos de hoje.",
        options: ["um dois", "um dois", "um dois tres", "um", "um dois"],
        hasFigure: true,
        subject: null,
        topic: null,
      }),
    ]);
    expect(profile.formats).toEqual({ multiple_choice: 0.5, true_false: 0.5 });
    expect(profile.style).toEqual({ negative: 0.5, julgue: 0.5, sharedContext: 0.5, figure: 0.5 });
    expect(profile.length.optionWords).toBe(2);
    expect(profile.unclassified).toBe(1);
    expect(profile.subjects).toHaveLength(1);
    expect(profile.subjects[0].share).toBe(1);
  });

  it("narrows to an area by role or matérias", () => {
    const questions = [q({ role: "Técnico Judiciário" }), q({ role: "Analista Judiciário – Área Judiciária", subject: pt, topic: crase })];
    expect(computeProfile(questions, { role: "analista" }).base.questions).toBe(1);
    expect(computeProfile(questions, { subjectIds: ["s-pt"] }).subjects[0].name).toBe("Língua Portuguesa");
    expect(computeProfile(questions, { subjectIds: [] }).base.questions).toBe(0);
  });

  it("is not a small sample with enough questions from two exams", () => {
    const questions = Array.from({ length: 60 }, (_, i) => q({ examId: i % 2 ? "a" : "b" }));
    expect(computeProfile(questions).smallSample).toBe(false);
  });

  it("handles an empty sample", () => {
    const profile = computeProfile([]);
    expect(profile.base).toEqual({ questions: 0, exams: 0, fromYear: null, toYear: null });
    expect(profile.smallSample).toBe(true);
    expect(profile.length.optionWords).toBeNull();
    expect(profileSummary(profile, "FGV")).toContain("ainda não há questões");
  });
});

describe("packed sample", () => {
  it("keeps every measure through the cache form", () => {
    const questions = [
      q({ examId: "a", year: 2024, statement: "Julgue: o ato NÃO é nulo.", context: "Texto-base." }),
      q({ examId: "a", year: 2024, subject: pt, topic: null, hasFigure: true }),
      q({ examId: "b", year: 2026, format: "multiple_choice", options: ["um dois", "um"], subject: null, topic: null }),
    ];
    const sample = packSample(questions);
    expect(sample.exams).toHaveLength(2);
    expect(sample.subjects).toHaveLength(2);
    expect(sample.topics).toHaveLength(1);
    expect(unpackSample(JSON.parse(JSON.stringify(sample)))).toEqual(questions);
    expect(computeProfile(unpackSample(sample))).toEqual(computeProfile(questions));
  });

  it("carries no text of the questions", () => {
    const sample = packSample([q({ statement: "Enunciado secreto da prova." })]);
    expect(JSON.stringify(sample)).not.toContain("secreto");
  });
});

describe("texts", () => {
  it("writes the base line", () => {
    expect(baseLine({ questions: 120, exams: 4, fromYear: 2023, toYear: 2026 })).toBe("120 questões de 4 provas, 2023 a 2026");
    expect(baseLine({ questions: 1, exams: 1, fromYear: 2024, toYear: 2024 })).toBe("1 questão de 1 prova, 2024");
  });

  it("summarizes the profile for a prompt, warning on a small sample", () => {
    const text = profileSummary(computeProfile([q({}), q({ examId: "e2", year: 2024, subject: pt, topic: crase })]), "Cebraspe");
    expect(text).toContain("Perfil da banca Cebraspe (2 questões de 2 provas, 2024 a 2025");
    expect(text).toContain("Amostra pequena");
    expect(text).toContain("100% certo/errado");
    expect(text).toMatch(/Matérias que mais caem: Direito Administrativo \(\d+%\), Língua Portuguesa/);
  });
});
