import { readFileSync } from "node:fs";
import { zipSync, strToU8 } from "fflate";
import { describe, expect, it, vi } from "vitest";
import { douItemFromArticle, douItemsFromArticles, organizationOf, parseDouArticle, type DouArticle } from "./dou-xml";

vi.mock("server-only", () => ({}));

const fixture = (name: string) => readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");

function act(fields: Partial<DouArticle> & { paragraphs: string[] }): DouArticle {
  const { paragraphs, ...rest } = fields;
  return {
    idMateria: "1",
    id: "10",
    name: "",
    pubName: "DO3",
    artType: "Edital",
    pubDate: "2026-12-18",
    artCategory: "Ministério da Educação/Universidade Federal de Uberlândia/Pró-Reitoria de Gestão de Pessoas",
    pdfPage: "http://pesquisa.in.gov.br/imprensa/jsp/visualiza/index.jsp?data=18/12/2026&jornal=530&pagina=88",
    identifica: "",
    ementa: "",
    titulo: "",
    subTitulo: "",
    texto: paragraphs.map((p) => `<p>${p}</p>`).join(""),
    ...rest,
  };
}

const PREAMBLE = "O Pró-Reitor de Gestão de Pessoas, no uso de suas atribuições, torna público que será realizado concurso público de provas e títulos para o cargo de Professor do Magistério Superior.";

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
      pageUrl: "https://pesquisa.in.gov.br/imprensa/jsp/visualiza/index.jsp?data=04/01/2027&jornal=530&pagina=81",
    });
    expect(item.summary).toMatch(/^Concurso público para o quadro de técnico-administrativos\. Torna pública a abertura/);
  });

  it("skips results and attachments", () => {
    expect(douItemFromArticle(parseDouArticle(fixture("dou-resultado.xml"))!)).toBeNull();
    expect(douItemFromArticle(parseDouArticle(fixture("dou-anexo.xml"))!)).toBeNull();
    expect(parseDouArticle("<html>login</html>")).toBeNull();
  });

  it("joins the parts of a split act before reading it", () => {
    const first = act({ idMateria: "24776346", id: "52758916", identifica: "EDITAL Nº 1 - ANPD, DE 18 DE DEZEMBRO DE 2026", paragraphs: [
      "EDITAL Nº 1 - ANPD, DE 18 DE DEZEMBRO DE 2026",
      "CONCURSO PÚBLICO PARA O PROVIMENTO DE VAGAS EM CARGOS DE ESPECIALISTA EM REGULAÇÃO",
      "O Diretor-Presidente torna pública a realização de concurso público, sob a responsabilidade do Cebraspe.",
      "REMUNERAÇÃO: R$ 17.726,42.",
      "6 DAS INSCRIÇÕES NO CONCURSO PÚBLICO",
    ], artCategory: "Ministério da Justiça/Agência Nacional de Proteção de Dados" });
    const last = act({ idMateria: "24776346", id: "52758931", pdfPage: null, paragraphs: ["ANEXO I", "CRONOGRAMA PREVISTO", "Período de solicitação de inscrições", "28/12/2026 a 25/1/2027"] });
    const [item] = douItemsFromArticles([last, first]);
    expect(item).toMatchObject({
      externalId: "24776346",
      title: "Agência Nacional de Proteção de Dados: EDITAL Nº 1 - ANPD, DE 18 DE DEZEMBRO DE 2026",
      banca: "Cebraspe",
      roles: ["Especialista em Regulação"],
      salaryMax: 17726.42,
      opensAt: "2026-12-28",
      closesAt: "2027-01-25",
      region: "nacional",
      pageUrl: "https://pesquisa.in.gov.br/imprensa/jsp/visualiza/index.jsp?data=18/12/2026&jornal=530&pagina=88",
    });
  });

  it("folds the complementary editais into the main one", () => {
    const main = act({ idMateria: "206", identifica: "EDITAL PROGEP Nº 206/2026", paragraphs: [
      "CONCURSO PÚBLICO DE PROVAS E TÍTULOS PARA PREENCHIMENTO DE VAGA(S) DE PROFESSOR(A) DO MAGISTÉRIO SUPERIOR",
      PREAMBLE,
      "5.2. As inscrições serão feitas pela internet, iniciando-se às 08 horas do dia 14/01/2027 e encerrando-se às 16 horas do dia 28/01/2027.",
    ] });
    const complement = (id: string, number: string) =>
      act({ idMateria: id, identifica: `EDITAL PROGEP Nº ${number}/2026`, paragraphs: [
        "COMPLEMENTAR AO EDITAL PROGEP Nº 206/2026 - CONCURSO PÚBLICO PARA CONTRATAÇÃO DE PROFESSOR(A) EFETIVO(A)",
        `${PREAMBLE} Campus Umuarama, em Uberlândia (MG). Inscrições conforme o edital principal. Serão oferecidas 1 (uma) vaga.`,
      ] });
    const items = douItemsFromArticles([complement("207", "207"), main, complement("208", "208")]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ externalId: "206", opensAt: "2027-01-14", closesAt: "2027-01-28", vacancies: "2 vagas", uf: "MG" });
    expect(items[0].summary).toContain("+2 editais complementares");
  });

  it("adds the heading to a title without number", () => {
    const item = douItemFromArticle(
      act({ identifica: "EDITAL DE 17 DE DEZEMBRO DE 2026", artCategory: "Ministério da Defesa/Comando da Marinha/Diretoria de Ensino", paragraphs: [
        "CONCURSO PÚBLICO DE ADMISSÃO ÀS ESCOLAS DE APRENDIZES-MARINHEIROS EM 2027 (CPAEAM/2027)",
        "O Serviço de Seleção do Pessoal da Marinha, no uso das atribuições, torna público que, no período de 25/01/2027 a 24/02/2027, estarão abertas as inscrições do Concurso Público de Admissão.",
      ] }),
    );
    expect(item?.title).toBe(
      "Comando da Marinha: EDITAL DE 17 DE DEZEMBRO DE 2026 (Concurso público de admissão às escolas de aprendizes-marinheiros em 2027 (CPAEAM/2027))",
    );
    expect(item).toMatchObject({ opensAt: "2027-01-25", closesAt: "2027-02-24" });
  });

  it("skips corrections whose type does not say so", () => {
    expect(
      douItemFromArticle(act({ identifica: "EDITAL Nº 2.843", paragraphs: ["RETIFICAÇÃO DO EDITAL", PREAMBLE, "Inscrições de 05/01/2027 a 04/02/2027."] })),
    ).toBeNull();
    expect(douItemFromArticle(act({ identifica: "EDITAL Nº 9", artType: "Aviso de Prorrogação", paragraphs: [PREAMBLE, "inscrições"] }))).toBeNull();
  });

  it("picks the institution out of artCategory", () => {
    expect(organizationOf("Ministério da Educação/Universidade Federal de Pernambuco/Pró-Reitoria de Gestão de Pessoas")).toBe(
      "Universidade Federal de Pernambuco",
    );
    expect(organizationOf("Editais e Avisos/Ministério da Gestão")).toBe("Ministério da Gestão");
    expect(organizationOf("Ministério da Fazenda/Secretaria Especial da Receita Federal do Brasil/Secretaria-Adjunta/Subsecretaria de Gestão Corporativa")).toBe(
      "Secretaria Especial da Receita Federal do Brasil",
    );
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
    const { items, deadlineUpdates } = douItemsFromZip(zip);
    expect(items.map((item) => item.externalId)).toEqual(["23999001"]);
    expect(deadlineUpdates).toEqual([]);
  });
});
