import { describe, expect, it } from "vitest";
import { searchSections, terms } from "./search";

const sql = { id: "m1", title: "SQL", content: "# SQL\n\n## SELECT\n\nConsulta básica.\n\n## Joins\n\nINNER JOIN e LEFT JOIN juntam tabelas.\n" };
const so = { id: "m2", title: "Sistemas operacionais", content: "## Escalonamento\n\nRound robin e prioridade.\n" };

describe("material search", () => {
  it("drops filler words and accents", () => {
    expect(terms("Me explica o que é a junção?")).toEqual(["juncao"]);
  });

  it("finds the section that talks about the question", () => {
    const hits = searchSections([sql, so], "como funciona o left join");
    expect(hits[0]).toMatchObject({ materialId: "m1", section: 2, heading: "Joins" });
    expect(hits[0].excerpt).toContain("LEFT JOIN");
    expect(searchSections([sql, so], "escalonamento round robin")[0]).toMatchObject({ materialId: "m2", section: 1 });
  });

  it("finds nothing for unrelated questions", () => {
    expect(searchSections([sql, so], "direito penal")).toEqual([]);
  });
});
