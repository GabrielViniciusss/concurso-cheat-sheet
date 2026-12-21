import { describe, expect, it } from "vitest";
import { formatSectionList, parseSectionList, parseSections } from "./sections";

describe("parseSections", () => {
  it("treats a single leading h1 as the title and numbers the h2s", () => {
    const sections = parseSections("# SQL\n\nIntro\n\n## Select\n\n### Where\n\n## Joins\n");
    expect(sections.map((s) => [s.number, s.title, s.id])).toEqual([
      [null, "SQL", "titulo"],
      ["1", "Select", "s-1"],
      ["1.1", "Where", "s-1-1"],
      ["2", "Joins", "s-2"],
    ]);
  });

  it("numbers several h1s as top-level sections", () => {
    const sections = parseSections("# Um\n\n# Dois\n\n## Dois A\n");
    expect(sections.map((s) => s.number)).toEqual(["1", "2", "2.1"]);
  });

  it("ignores headings inside code blocks and reads inline markup as text", () => {
    const sections = parseSections("## `SELECT` e **joins**\n\n```md\n## não é seção\n```\n\nTítulo setext\n---\n");
    expect(sections.map((s) => [s.number, s.title])).toEqual([
      ["1", "SELECT e joins"],
      ["2", "Título setext"],
    ]);
  });

  it("returns nothing for text without headings", () => {
    expect(parseSections("só um parágrafo")).toEqual([]);
  });
});

describe("section lists", () => {
  it("parse numbers and ranges", () => {
    expect(parseSectionList("1, 3-5")).toEqual([1, 3, 4, 5]);
    expect(parseSectionList("2 a 4; 1")).toEqual([1, 2, 3, 4]);
    expect(parseSectionList("")).toEqual([]);
  });

  it("reject nonsense and out-of-range numbers", () => {
    expect(parseSectionList("um")).toBeNull();
    expect(parseSectionList("5-3")).toBeNull();
    expect(parseSectionList("0")).toBeNull();
    expect(parseSectionList("1-9", 4)).toBeNull();
  });

  it("format back compactly", () => {
    expect(formatSectionList([5, 1, 3, 4])).toBe("1, 3 a 5");
    expect(formatSectionList([1, 2])).toBe("1, 2");
  });
});
