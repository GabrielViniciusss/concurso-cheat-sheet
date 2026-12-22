import { describe, expect, it } from "vitest";
import { deadline, matchesText, parseRadarFilter, radarHref, truncateList } from "./filter";

describe("radar filter", () => {
  it("reads and writes the search params", () => {
    const filter = parseRadarFilter({
      busca: "  tribunal  ",
      uf: "pe",
      regiao: "Nordeste",
      cargo: "analista",
      escolaridade: "superior",
      salario: "5.000",
      inscricoes: "todas",
      pagina: "2",
    });
    expect(filter).toEqual({
      q: "tribunal",
      uf: "PE",
      region: "nordeste",
      role: "analista",
      education: "superior",
      minSalary: 5000,
      all: true,
    });
    expect(radarHref(filter, 2)).toBe("/radar?busca=tribunal&uf=PE&regiao=nordeste&cargo=analista&escolaridade=superior&salario=5000&inscricoes=todas&pagina=2");
  });

  it("ignores invalid values", () => {
    expect(parseRadarFilter({ uf: "XX", regiao: "lua", escolaridade: "doutorado", salario: "abc", inscricoes: "sim" })).toEqual({});
    expect(radarHref({})).toBe("/radar");
  });

  it("matches text without accents in title, órgão and roles", () => {
    const item = { title: "TRT 6", organization: "Tribunal Regional do Trabalho", banca: "FCC", roles: ["Técnico Judiciário"], area: null };
    expect(matchesText(item, { q: "tribunal tecnico" })).toBe(true);
    expect(matchesText(item, { role: "técnico" })).toBe(true);
    expect(matchesText(item, { role: "analista" })).toBe(false);
    expect(matchesText(item, {})).toBe(true);
  });
});

describe("deadline", () => {
  it("counts the days left", () => {
    expect(deadline("2027-01-10", "2027-01-01")).toEqual({ label: "Faltam 9 dias para encerrar", tone: "open" });
    expect(deadline("2027-01-05", "2027-01-01").tone).toBe("soon");
    expect(deadline("2027-01-02", "2027-01-01").label).toBe("Falta 1 dia para encerrar");
    expect(deadline("2027-01-01", "2027-01-01").label).toBe("Inscrições encerram hoje");
    expect(deadline("2026-12-31", "2027-01-01")).toEqual({ label: "Inscrições encerradas", tone: "closed" });
    expect(deadline(null, "2027-01-01").tone).toBe("unknown");
  });

  it("truncates lists", () => {
    expect(truncateList(["a", "b", "c"], 2)).toEqual({ shown: ["a", "b"], more: 1 });
  });
});
