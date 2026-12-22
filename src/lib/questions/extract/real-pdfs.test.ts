// Runs the extractors on real exam PDFs kept out of git in .fixtures/provas (see docs/features/questions).
// Skipped when the files are not there.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const dir = ".fixtures/provas";
const has = (f: string) => existsSync(`${dir}/${f}`);

async function load(file: string) {
  const { readPdf } = await import("./pdf");
  return readPdf(new Uint8Array(readFileSync(`${dir}/${file}`)));
}

describe.runIf(has("cns105-analista-judiciario-economia-t01.pdf"))("FGV booklet", () => {
  it("finds 70 questions with five options", async () => {
    const { extractBooklet } = await import("./booklet");
    const result = extractBooklet(await load("cns105-analista-judiciario-economia-t01.pdf"));
    if (process.env.DUMP) writeFileSync(`${process.env.DUMP}/${expect.getState().currentTestName?.split(" ")[0]}.json`, JSON.stringify(result, null, 1));
    expect(result.format).toBe("multiple_choice");
    expect(result.missing).toEqual([]);
    expect(result.questions.length).toBe(70);
    expect(result.questions.filter((q) => q.options.length !== 5).map((q) => q.number)).toEqual([]);
  });
});

describe.runIf(has("analista-tributario-rfb200-tipo-1.pdf"))("FGV booklet, mixed-case headings", () => {
  it("finds 60 questions and the matéria of each", async () => {
    const { extractBooklet } = await import("./booklet");
    const result = extractBooklet(await load("analista-tributario-rfb200-tipo-1.pdf"));
    expect(result.questions.length).toBe(60);
    expect(result.missing).toEqual([]);
    expect(result.questions[0].section).toBe("Administração Aduaneira e Modelo de Controle - MCA");
    expect(result.questions.filter((q) => q.options.length !== 5).map((q) => q.number)).toEqual([]);
  });
});

describe.runIf(has("094_PF_CB1_01.pdf"))("Cebraspe booklet, other layout", () => {
  it("finds the items in order", async () => {
    const { extractBooklet } = await import("./booklet");
    const result = extractBooklet(await load("094_PF_CB1_01.pdf"));
    expect(result.format).toBe("true_false");
    expect(result.missing).toEqual([]);
    expect(result.questions[0].number).toBe(1);
    expect(result.questions[0].statement).toMatch(/^Dada a relação de contraste/);
  });
});

describe.runIf(has("106_PF_016_01.pdf"))("Cebraspe booklet that starts mid-sequence", () => {
  it("starts at the caderno's first item", async () => {
    const { extractBooklet } = await import("./booklet");
    const result = extractBooklet(await load("106_PF_016_01.pdf"));
    expect(result.format).toBe("true_false");
    expect(result.missing).toEqual([]);
    expect(result.questions.length).toBeGreaterThan(10);
  });
});

describe.runIf(has("106_PF_CB2_01.pdf"))("Cebraspe booklet", () => {
  it("finds the items and their base texts", async () => {
    const { extractBooklet } = await import("./booklet");
    const result = extractBooklet(await load("106_PF_CB2_01.pdf"));
    if (process.env.DUMP) writeFileSync(`${process.env.DUMP}/${expect.getState().currentTestName?.split(" ")[0]}.json`, JSON.stringify(result, null, 1));
    expect(result.format).toBe("true_false");
    expect(result.missing).toEqual([]);
    expect(result.questions.length).toBe(60);
    expect(result.questions.every((q) => q.context !== null)).toBe(true);
  });
});

describe.runIf(has("tjmt_servidor_gabarito_definitivo.pdf"))("FGV answer key", () => {
  it("reads every cargo and tipo, with annulled questions", async () => {
    const { parseAnswerKey, matchSection } = await import("./answer-key");
    const sections = parseAnswerKey(await load("tjmt_servidor_gabarito_definitivo.pdf"));
    if (process.env.DUMP) writeFileSync(`${process.env.DUMP}/fgv-key.json`, JSON.stringify(sections, null, 1));
    const economia = sections.find((s) => /Economia - TIPO 1/.test(s.title));
    expect(economia?.format).toBe("multiple_choice");
    expect(Object.keys(economia!.answers).length).toBe(70);
    expect(economia!.answers[1]).toBe("D");
    expect(economia!.answers[7]).toBeNull();
    expect(economia!.answers[70]).toBe("E");
    const at = matchSection(sections, {
      fileName: "cns105-analista-judiciario-economia-t01.pdf",
      firstPage: "TRIBUNAL DE JUSTIÇA DE MATO GROSSO ANALISTA JUDICIÁRIO – ECONOMIA TIPO 1 – BRANCA",
    });
    expect(sections[at]).toBe(economia);
  });

  it.runIf(has("cns105-analista-judiciario-economia-t01.pdf"))("matches the booklet by its real cover, small caps included", async () => {
    const { parseAnswerKey, matchSection } = await import("./answer-key");
    const { pageText } = await import("./lines");
    const sections = parseAnswerKey(await load("tjmt_servidor_gabarito_definitivo.pdf"));
    const cover = pageText((await load("cns105-analista-judiciario-economia-t01.pdf"))[0]);
    expect(cover).toContain("ANALISTA JUDICIÁRIO ECONOMIA");
    const at = matchSection(sections, { fileName: "prova.pdf", firstPage: cover });
    expect(sections[at]?.title).toBe("Analista Judiciário - Economia - TIPO 1");
  });
});

describe.runIf(has("gab_106_PF_CB2_01.pdf"))("Cebraspe answer key", () => {
  it("reads certo/errado with annulled items and the caderno code", async () => {
    const { parseAnswerKey, matchSection } = await import("./answer-key");
    const sections = parseAnswerKey(await load("gab_106_PF_CB2_01.pdf"));
    if (process.env.DUMP) writeFileSync(`${process.env.DUMP}/cb-key.json`, JSON.stringify(sections, null, 1));
    const cb2 = sections.find((s) => s.code === "106_PF_CB2_01");
    expect(cb2?.format).toBe("true_false");
    expect(Object.keys(cb2!.answers).length).toBe(60);
    expect(cb2!.answers[1]).toBe("E");
    expect(cb2!.answers[37]).toBeNull();
    expect(sections[matchSection(sections, { fileName: "106_PF_CB2_01.pdf", firstPage: "" })]).toBe(cb2);
  });
});
