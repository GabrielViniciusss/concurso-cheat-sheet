import { describe, expect, it } from "vitest";
import { answerFor } from "./answer-for";
import {
  asReviewStatus,
  countdown,
  escapeMarkdown,
  filterToParams,
  filterToQuery,
  inSharedBank,
  isGenericHeading,
  optionsOf,
  originLabel,
  parseFilter,
  tidyHeading,
  unescapeMarkdown,
} from "./model";

const ID = "0b9f7c1e-3c55-4c4e-9a43-7d1f0b4c2a10";

describe("parseFilter", () => {
  it("keeps only valid values", () => {
    expect(
      parseFilter({ materia: ID, banca: "not-a-uuid", ano: "1700", formato: "true_false", dificuldade: "4", situacao: "wrong", busca: "  licitação  ", todas: "1" }),
    ).toEqual({ subject: ID, format: "true_false", situation: "wrong", q: "licitação", all: true });
  });

  it("round-trips through the query string", () => {
    const filter = parseFilter({ prova: ID, ano: "2024", orgao: "TJ-MT", origem: "original" });
    expect(parseFilter(Object.fromEntries(filterToParams(filter)))).toEqual(filter);
  });
});

describe("filterToQuery", () => {
  it("hides annulled and outdated by default", () => {
    expect(filterToQuery({})).toEqual({ statuses: ["valid"] });
    expect(filterToQuery({ all: true }).statuses).toEqual(["valid", "annulled", "outdated"]);
  });

  it("narrows to the concurso's matérias and banca unless one is chosen", () => {
    expect(filterToQuery({}, { subjects: ["a", "b"], banca: "x" })).toMatchObject({ subjects: ["a", "b"], scope_banca: "x" });
    expect(filterToQuery({ subject: "c", banca: "y" }, { subjects: ["a"], banca: "x" })).toMatchObject({ subjects: ["c"], banca: "y" });
  });
});

describe("escapeMarkdown", () => {
  it("shows exam text as printed", () => {
    const text = "Custa R$ 7,00 * 2 = R$ 14,00\n\n1. item\n# não é título";
    const escaped = escapeMarkdown(text);
    expect(escaped).toContain("R\\$ 7,00 \\* 2");
    expect(escaped).toContain("1\\. item");
    expect(escaped).toContain("\\# não");
    expect(unescapeMarkdown(escaped)).toBe(text);
  });
});

describe("headings", () => {
  it("tidies capitals and spots generic blocks", () => {
    expect(tidyHeading("DIREITO ADMINISTRATIVO E DAS LICITAÇÕES")).toBe("Direito Administrativo e das Licitações");
    expect(tidyHeading("Economia")).toBe("Economia");
    expect(isGenericHeading("CONHECIMENTOS ESPECÍFICOS")).toBe(true);
    expect(isGenericHeading("Língua Portuguesa")).toBe(false);
  });
});

describe("optionsOf", () => {
  it("gives certo/errado to true_false items", () => {
    expect(optionsOf("true_false", null).map((o) => o.letter)).toEqual(["C", "E"]);
    expect(optionsOf("multiple_choice", [{ letter: "A", text: "x" }, { bad: 1 }])).toEqual([{ letter: "A", text: "x" }]);
  });
});

describe("countdown", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  it("shows days and hours, then hours and minutes", () => {
    expect(countdown(new Date("2026-12-24T17:30:00Z"), now)).toBe("3 dias e 5 horas");
    expect(countdown(new Date("2026-12-21T13:01:00Z"), now)).toBe("1 hora e 1 minuto");
    expect(countdown(new Date("2026-12-21T11:00:00Z"), now)).toBe("0 minutos");
  });
});

describe("answerFor", () => {
  const section = { title: "", code: null, format: "multiple_choice" as const, answers: { 1: "A", 2: null } };
  it("reads the answer, annulled and missing", () => {
    expect(answerFor(section, 1)).toEqual({ answer: "A", status: "valid", missing: false });
    expect(answerFor(section, 2)).toEqual({ answer: null, status: "annulled", missing: false });
    expect(answerFor(section, 3)).toEqual({ answer: null, status: "valid", missing: true });
    expect(answerFor(undefined, 1).missing).toBe(true);
  });
});

describe("inédita review", () => {
  it("labels an inédita by its review state", () => {
    expect(originLabel("ai", "pending")).toBe("Inédita, não revisada");
    expect(originLabel("ai", "rejected")).toBe("Inédita recusada na revisão");
    expect(originLabel("ai", "approved")).toBe("Inédita");
    expect(originLabel("original", null)).toBe("Original");
    expect(originLabel("manual", null)).toBe("Minha");
    expect(originLabel("community", null)).toBe("Da comunidade");
  });

  it("puts an inédita in the shared bank only once approved", () => {
    expect(inSharedBank({ origin: "ai", ownerId: null, review: "pending" })).toBe(false);
    expect(inSharedBank({ origin: "ai", ownerId: null, review: "rejected" })).toBe(false);
    expect(inSharedBank({ origin: "ai", ownerId: null, review: "approved" })).toBe(true);
    expect(inSharedBank({ origin: "original", ownerId: null, review: null })).toBe(true);
    expect(inSharedBank({ origin: "manual", ownerId: ID, review: null })).toBe(false);
    expect(inSharedBank({ origin: "community", ownerId: null, review: null })).toBe(true);
  });

  it("reads only known review states", () => {
    expect(asReviewStatus("pending")).toBe("pending");
    expect(asReviewStatus("other")).toBeNull();
    expect(asReviewStatus(null)).toBeNull();
  });
});
