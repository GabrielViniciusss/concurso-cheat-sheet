import { describe, expect, it } from "vitest";
import { checkSimilarity, findLookalikes, isTooSimilar, shingles, similarity } from "./similarity";

const original =
  "Acerca dos atos administrativos, julgue o item a seguir. A revogação de ato administrativo discricionário produz efeitos retroativos, alcançando os atos já praticados desde a sua edição.";

describe("shingles", () => {
  it("ignores case, accents and punctuation", () => {
    expect(shingles("Ação, AÇÃO! ação")).toEqual(shingles("acao acao acao"));
  });

  it("keeps a short text as one shingle", () => {
    expect([...shingles("Certo errado")]).toEqual(["certo errado"]);
    expect(shingles("  ").size).toBe(0);
  });
});

describe("similarity", () => {
  it("is 1 for the same text and 0 for unrelated ones", () => {
    const a = shingles(original);
    expect(similarity(a, a).jaccard).toBe(1);
    expect(similarity(a, shingles("Em SQL, a cláusula HAVING filtra grupos depois do GROUP BY.")).jaccard).toBe(0);
  });

  it("flags a light rewording and a copied passage inside a longer text", () => {
    const reworded = original.replace("julgue o item a seguir", "julgue o próximo item");
    expect(isTooSimilar(shingles(original), shingles(reworded))).toBe(true);
    const padded = `Considere a situação hipotética de um servidor de um tribunal estadual que pediu a revisão de uma decisão da chefia. ${original}`;
    expect(isTooSimilar(shingles(original), shingles(padded))).toBe(true);
  });

  it("accepts a question on the same topic with its own wording", () => {
    const own =
      "Maria, servidora do tribunal, teve uma licença concedida e depois revogada pela chefia por conveniência. Nessa situação, os efeitos da revogação não atingem o período em que a licença foi usufruída.";
    expect(isTooSimilar(shingles(original), shingles(own))).toBe(false);
  });
});

describe("checkSimilarity", () => {
  it("drops candidates close to an original or to an earlier candidate, keeping the first", () => {
    const fresh = "Em SQL, a cláusula HAVING filtra grupos formados pelo GROUP BY, enquanto WHERE filtra linhas antes do agrupamento.";
    const dup = "Em SQL, a cláusula HAVING filtra grupos formados pelo GROUP BY, enquanto WHERE filtra as linhas antes do agrupamento.";
    expect(checkSimilarity([original, fresh, dup], [original])).toEqual([
      { index: 0, tooSimilar: "original" },
      { index: 1, tooSimilar: null },
      { index: 2, tooSimilar: "generated" },
    ]);
  });
});

describe("findLookalikes", () => {
  const reworded = original.replace("julgue o item a seguir", "julgue o próximo item");
  const unrelated = "Em SQL, a cláusula HAVING filtra grupos depois do GROUP BY, e WHERE filtra linhas antes do agrupamento.";

  it("pairs two queued near-duplicates both ways and leaves the distinct one alone", () => {
    const found = findLookalikes(
      [
        { id: "a", group: "adm", text: original },
        { id: "b", group: "adm", text: reworded },
        { id: "c", group: "adm", text: unrelated },
      ],
      [],
    );
    expect(Object.fromEntries(found)).toEqual({ a: "b", b: "a" });
  });

  it("points a queued item at an approved one of the same matéria only", () => {
    const queue = [{ id: "a", group: "adm", text: original }];
    expect(findLookalikes(queue, [{ id: "x", group: "adm", text: reworded }]).get("a")).toBe("x");
    expect(findLookalikes(queue, [{ id: "x", group: "const", text: reworded }]).size).toBe(0);
  });

  it("prefers another queued item, ignores itself in the reference and items without a matéria", () => {
    const queue = [
      { id: "a", group: "adm", text: original },
      { id: "b", group: "adm", text: reworded },
    ];
    const reference = [
      { id: "a", group: "adm", text: original },
      { id: "x", group: "adm", text: original },
    ];
    expect(findLookalikes(queue, reference).get("a")).toBe("b");
    expect(findLookalikes([{ id: "a", group: null, text: original }], [{ id: "x", group: null, text: original }]).size).toBe(0);
  });
});
