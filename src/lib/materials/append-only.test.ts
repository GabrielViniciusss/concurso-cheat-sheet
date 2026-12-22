import { describe, expect, it } from "vitest";
import { insertAfterSection, onlyAdds } from "./append-only";

const doc = "# SQL\n\n## SELECT\n\nTexto um.\n\n## Joins\n\nTexto dois.\n";

describe("apenas adicione", () => {
  it("accepts additions anywhere and rejects any removal or change", () => {
    expect(onlyAdds(doc, `${doc}\n## Índices\n\nNovo.\n`)).toBe(true);
    expect(onlyAdds(doc, doc.replace("Texto um.", "Texto um.\n\nExemplo novo."))).toBe(true);
    expect(onlyAdds(doc, doc.replace("Texto um.", "Texto 1."))).toBe(false);
    expect(onlyAdds(doc, doc.replace("## Joins\n\nTexto dois.\n", ""))).toBe(false);
    // Reordering removes a line from its place.
    expect(onlyAdds("a\nb", "b\na")).toBe(false);
  });

  it("inserts after a section, before the next one", () => {
    const after = insertAfterSection(doc, 1, "Exemplo: `SELECT 1;`");
    expect(after).toBe("# SQL\n\n## SELECT\n\nTexto um.\n\nExemplo: `SELECT 1;`\n\n## Joins\n\nTexto dois.\n");
    expect(onlyAdds(doc, after)).toBe(true);
  });

  it("appends at the end when there is no such section", () => {
    const after = insertAfterSection(doc, null, "## Índices\n\nNovo.");
    expect(after.endsWith("Texto dois.\n\n## Índices\n\nNovo.\n")).toBe(true);
    expect(insertAfterSection(doc, 9, "x").endsWith("Texto dois.\n\nx\n")).toBe(true);
    expect(insertAfterSection("", null, "x")).toBe("x\n");
  });
});
