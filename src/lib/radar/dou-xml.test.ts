import { readFileSync } from "node:fs";
import { zipSync, strToU8 } from "fflate";
import { describe, expect, it, vi } from "vitest";
import { douItemFromArticle, organizationOf, parseDouArticle } from "./dou-xml";

vi.mock("server-only", () => ({}));

const fixture = (name: string) => readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");

describe("INlabs XML", () => {
  it("parses the documented schema (BOM, attributes, CDATA)", () => {
    const article = parseDouArticle(fixture("dou-edital.xml"))!;
    expect(article.idMateria).toBe("23999001");
    expect(article.pubName).toBe("DO3");
    expect(article.artType).toBe("Edital");
    expect(article.pubDate).toBe("2027-01-04");
    expect(article.pdfPage).toBe("http://pesquisa.in.gov.br/imprensa/jsp/visualiza/index.jsp?data=04/01/2027&jornal=530&pagina=81");
    expect(article.identifica).toBe("EDITAL Nº 12, DE 3 DE JANEIRO DE 2027");
    expect(article.ementa).toBe("");
    expect(article.texto).toContain('<p class="identifica">');
  });

  it("turns an opening notice into a Radar item", () => {
    const item = douItemFromArticle(parseDouArticle(fixture("dou-edital.xml"))!)!;
    expect(item).toMatchObject({
      externalId: "23999001",
      title: "Universidade Federal de Pernambuco: EDITAL Nº 12, DE 3 DE JANEIRO DE 2027",
      organization: "Universidade Federal de Pernambuco",
      banca: "FGV",
      roles: ["Técnico em Assuntos Educacionais", "Assistente em Administração"],
      vacancies: "8 vagas",
      salaryText: "até R$ 4.556,92",
      salaryMax: 4556.92,
      education: ["medio", "superior"],
      uf: "PE",
      region: "nordeste",
      opensAt: "2027-01-05",
      closesAt: "2027-02-04",
      publishedOn: "2027-01-04",
      pageUrl: expect.stringContaining("pesquisa.in.gov.br"),
    });
    expect(item.summary).toMatch(/^CONCURSO PÚBLICO PARA O QUADRO/);
  });

  it("skips results and attachments", () => {
    expect(douItemFromArticle(parseDouArticle(fixture("dou-resultado.xml"))!)).toBeNull();
    expect(douItemFromArticle(parseDouArticle(fixture("dou-anexo.xml"))!)).toBeNull();
    expect(parseDouArticle("<html>login</html>")).toBeNull();
  });

  it("picks the institution out of artCategory", () => {
    expect(organizationOf("Ministério da Educação/Universidade Federal de Pernambuco/Pró-Reitoria de Gestão de Pessoas")).toBe(
      "Universidade Federal de Pernambuco",
    );
    expect(organizationOf("Editais e Avisos/Ministério da Gestão")).toBe("Ministério da Gestão");
    expect(organizationOf("")).toBeNull();
  });

  it("reads a day's ZIP, skipping big acts and other files", async () => {
    const { douItemsFromZip } = await import("./sources/dou");
    const zip = zipSync({
      "530_20270104_23999001.xml": strToU8(fixture("dou-edital.xml")),
      "530_20270104_23999002.xml": strToU8(fixture("dou-resultado.xml")),
      "530_20270104_23999009.xml": strToU8(fixture("dou-edital.xml").replace("23999001", "23999009") + " ".repeat(210_000)),
      "1_MAP_1_001.jpg": new Uint8Array([1, 2, 3]),
    });
    const items = douItemsFromZip(zip);
    expect(items.map((item) => item.externalId)).toEqual(["23999001"]);
  });
});
