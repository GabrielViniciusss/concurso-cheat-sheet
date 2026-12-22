import { describe, expect, it } from "vitest";
import { foldKey, materialFromAi } from "./generate";

describe("materials written by the AI", () => {
  it("folds a topic like the SQL fold_text", () => {
    expect(foldKey("  Crase.   Regência  NOMINAL ")).toBe("crase. regencia nominal");
  });

  it("unwraps a fenced answer and keeps the title", () => {
    const raw = "Aqui está:\n```markdown\n# Crase\n\n## Regra geral\n\nTexto.\n\n## Casos proibidos\n\nTexto.\n```";
    const material = materialFromAi(raw.slice(raw.indexOf("```")), "Crase.");
    expect(material?.title).toBe("Crase");
    expect(material?.content.startsWith("# Crase\n")).toBe(true);
  });

  it("drops chatter before the title and refuses text without sections", () => {
    expect(materialFromAi("Claro!\n# SQL\n\n## SELECT\n\na\n\n## JOIN\n\nb", "x")?.content.startsWith("# SQL")).toBe(true);
    expect(materialFromAi("# Só título\n\nSem seções.", "x")).toBeNull();
  });
});
