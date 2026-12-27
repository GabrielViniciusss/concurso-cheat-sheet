import { describe, expect, it } from "vitest";
import { applyDeadlineUpdate, describeDeadlineChange, matchDeadlineUpdate, readDeadlineChanges, type DeadlineUpdate } from "./deadline";
import { douDeadlineUpdate, douDeadlineUpdates, douItemFromArticle, type DouArticle } from "./dou-xml";
import { editalRefs, registrationChange, registrationInAnnex, registrationSite } from "./text";

// Later acts that move the registration period of a concurso already in the Radar, and openings whose schedule is
// only in an annex. Every text here is written for the test (synthetic), in the shape of real section 3 acts.

function act(fields: Partial<DouArticle> & { paragraphs: string[] }): DouArticle {
  const { paragraphs, ...rest } = fields;
  return {
    idMateria: "500",
    id: "5000",
    name: "",
    pubName: "DO3",
    artType: "Edital",
    pubDate: "2027-01-12",
    artCategory: "Ministério da Educação/Universidade Federal do Exemplo/Pró-Reitoria de Gestão de Pessoas",
    pdfPage: "http://pesquisa.in.gov.br/imprensa/jsp/visualiza/index.jsp?data=12/01/2027&jornal=530&pagina=70",
    identifica: "EDITAL Nº 3, DE 11 DE JANEIRO DE 2027",
    ementa: "",
    titulo: "",
    subTitulo: "",
    texto: paragraphs.map((p) => `<p>${p}</p>`).join(""),
    ...rest,
  };
}

const PREAMBLE = "O Pró-Reitor de Gestão de Pessoas da Universidade Federal do Exemplo, no uso de suas atribuições,";

describe("acts that change the registration period", () => {
  it("reads a prorrogação with only the new last day", () => {
    const update = douDeadlineUpdate(
      act({
        artType: "Aviso de Prorrogação",
        paragraphs: [
          `${PREAMBLE} torna pública a prorrogação das inscrições do concurso público de que trata o Edital nº 206/2026, publicado no Diário Oficial da União de 18 de dezembro de 2026.`,
          "1. Ficam prorrogadas as inscrições até as 23h59 do dia 20 de fevereiro de 2027.",
        ],
      }),
    );
    expect(update).toMatchObject({
      actId: "500",
      kind: "prorrogacao",
      organization: "Universidade Federal do Exemplo",
      refs: ["206/2026"],
      publishedOn: "2027-01-12",
      opensAt: null,
      closesAt: "2027-02-20",
      url: "https://pesquisa.in.gov.br/imprensa/jsp/visualiza/index.jsp?data=12/01/2027&jornal=530&pagina=70",
    });
  });

  it("reads a retificação's leia-se, and a reabertura with a range", () => {
    const retification = douDeadlineUpdate(
      act({
        artType: "Retificação",
        paragraphs: [
          `${PREAMBLE} resolve retificar o Edital nº 206/2026, de 17 de dezembro de 2026, do concurso público para o cargo de Professor, conforme segue:`,
          "No item 4.1, onde se lê: “As inscrições serão realizadas no período de 05/01/2027 a 04/02/2027”, leia-se: “As inscrições serão realizadas no período de 05/01/2027 a 11/02/2027”.",
        ],
      }),
    );
    expect(retification).toMatchObject({ kind: "retificacao", refs: ["206/2026"], opensAt: "2027-01-05", closesAt: "2027-02-11" });

    const reopening = douDeadlineUpdate(
      act({
        paragraphs: [
          `${PREAMBLE} torna pública a reabertura das inscrições do concurso público regido pelo Edital nº 12, de 3 de janeiro de 2027, para o cargo de Técnico em Assuntos Educacionais.`,
          "As inscrições ficam reabertas no período de 15/01/2027 a 29/01/2027.",
        ],
      }),
    );
    expect(reopening).toMatchObject({ kind: "reabertura", refs: ["12/2027"], opensAt: "2027-01-15", closesAt: "2027-01-29" });
  });

  it("leaves alone acts that move other deadlines or cite no edital", () => {
    const exemption = act({
      artType: "Aviso de Prorrogação",
      paragraphs: [
        `${PREAMBLE} torna pública a prorrogação do prazo do concurso público do Edital nº 206/2026.`,
        "Fica prorrogado o prazo de solicitação de isenção da taxa de inscrição até 20/01/2027.",
      ],
    });
    expect(douDeadlineUpdate(exemption)).toBeNull();

    const noEdital = act({
      identifica: "AVISO",
      artType: "Aviso de Prorrogação",
      paragraphs: [`${PREAMBLE} torna pública a prorrogação das inscrições do concurso público até 20/02/2027.`],
    });
    expect(douDeadlineUpdate(noEdital)).toBeNull();

    // A new last day before the act itself is a typo or another date: the listed one stays.
    const past = act({
      artType: "Aviso de Prorrogação",
      paragraphs: [`${PREAMBLE} torna pública a prorrogação das inscrições do concurso público do Edital nº 206/2026 até 10/01/2027.`],
    });
    expect(douDeadlineUpdate(past)).toBeNull();

    // An opening is not an update.
    const opening = act({
      paragraphs: [`${PREAMBLE} torna público que será realizado concurso público. As inscrições estarão abertas de 05/01/2027 a 04/02/2027.`],
    });
    expect(douDeadlineUpdate(opening)).toBeNull();
  });

  it("joins the parts of a split act before reading it", () => {
    const first = act({ id: "5001", artType: "Aviso de Prorrogação", paragraphs: [`${PREAMBLE} torna pública a prorrogação das inscrições do concurso público do Edital nº 206/2026.`] });
    const second = act({ id: "5002", identifica: "", paragraphs: ["Ficam prorrogadas as inscrições até 27/02/2027."] });
    expect(douDeadlineUpdates([second, first]).map((u) => u.closesAt)).toEqual(["2027-02-27"]);
  });
});

describe("text helpers", () => {
  it("reads the editais an act cites", () => {
    expect(editalRefs("Edital nº 206/2026 e EDITAL Nº 1, DE 17 DE DEZEMBRO DE 2026")).toEqual(["206/2026", "1/2026"]);
    expect(editalRefs("Edital nº 160/IFAL, de 16 de dezembro de 2026; Edital PROGEP nº 002/2026")).toEqual(["160/2026", "2/2026"]);
    expect(editalRefs("Edital nº 2.843, de 14 de dezembro de 2026")).toEqual(["2843/2026"]);
    expect(editalRefs("Processo nº 23072.234609/2026-80")).toEqual([]);
  });

  it("reads the new period in plain sentences", () => {
    expect(registrationChange("O período de inscrição passa a ser de 05/01/2027 a 25/01/2027.", 2027, "2027-01-04")).toEqual({
      opensAt: "2027-01-05",
      closesAt: "2027-01-25",
    });
    expect(registrationChange("Ficam prorrogadas as inscrições para o dia 3 de março.", 2027, "2027-01-04")).toEqual({ opensAt: null, closesAt: "2027-03-03" });
    expect(registrationChange("Fica alterado o local de prova.", 2027, "2027-01-04")).toBeNull();
  });

  it("tells a schedule in an annex, and finds the registration site", () => {
    const text =
      "6.1. Será admitida inscrição somente via internet, no endereço eletrônico https://concursos.exemplo.edu.br/editais/, no período descrito no cronograma (Anexo I).\n6.4.2. A taxa de inscrição é paga em https://fundacao.exemplo.org.br/.";
    expect(registrationInAnnex(text)).toBe(true);
    expect(registrationSite(text)).toBe("https://concursos.exemplo.edu.br/editais/");
    expect(registrationInAnnex("1.11. Constam deste edital os anexos: Anexo I - Cronograma; Anexo II - Conteúdo.")).toBe(false);
    expect(registrationSite("A taxa de inscrição é paga em https://fundacao.exemplo.org.br/.")).toBeNull();
  });

  it("marks an opening whose period is only in the annex", () => {
    const item = douItemFromArticle(
      act({
        artType: "Edital de Concurso Público",
        identifica: "EDITAL Nº 19, DE 18 DE DEZEMBRO DE 2026",
        pubDate: "2026-12-21",
        paragraphs: [
          "O Reitor da Universidade Federal do Exemplo, no uso de suas atribuições, torna pública a abertura de inscrições e estabelece normas para a realização de concurso público para o cargo de Professor do Magistério Superior.",
          "6.1. Será admitida inscrição somente via internet, no endereço eletrônico https://concursos.exemplo.edu.br/, no período descrito no cronograma (Anexo I).",
        ],
      }),
    );
    expect(item).toMatchObject({ closesAt: null, deadlineInAnnex: true, registrationUrl: "https://concursos.exemplo.edu.br/" });
  });
});

describe("matching and applying", () => {
  const update: DeadlineUpdate = {
    actId: "500",
    kind: "prorrogacao",
    organization: "Universidade Federal do Exemplo",
    refs: ["206/2026"],
    publishedOn: "2027-01-12",
    opensAt: null,
    closesAt: "2027-02-20",
    url: "https://pesquisa.in.gov.br/x",
  };
  const item = (id: string, title: string, organization = "Universidade Federal do Exemplo", published_on = "2026-12-18") => ({
    id,
    title,
    organization,
    published_on,
  });

  it("finds the one item of the same órgão with the cited edital", () => {
    const items = [
      item("a", "Universidade Federal do Exemplo: EDITAL Nº 206/2026"),
      item("b", "Universidade Federal do Exemplo: EDITAL Nº 207/2026"),
      item("c", "Universidade Federal de Outro Lugar: EDITAL Nº 206/2026", "Universidade Federal de Outro Lugar"),
    ];
    expect(matchDeadlineUpdate(update, items)?.id).toBe("a");
    expect(matchDeadlineUpdate(update, [...items, item("d", "UNIVERSIDADE FEDERAL DO EXEMPLO: Edital nº 206/2026")])).toBeNull(); // ambiguous
    expect(matchDeadlineUpdate(update, [item("e", "Universidade Federal do Exemplo: EDITAL Nº 206/2026", undefined, "2027-02-01")])).toBeNull(); // later
  });

  it("moves the deadline once, keeping what it was", () => {
    const listed = { opens_at: "2027-01-05", closes_at: "2027-02-04", deadline_changes: [] };
    const next = applyDeadlineUpdate(listed, update)!;
    expect(next.opens_at).toBe("2027-01-05");
    expect(next.closes_at).toBe("2027-02-20");
    expect(next.deadline_changes).toEqual([
      {
        actId: "500",
        kind: "prorrogacao",
        publishedOn: "2027-01-12",
        opensBefore: "2027-01-05",
        opensAfter: "2027-01-05",
        closesBefore: "2027-02-04",
        closesAfter: "2027-02-20",
        url: "https://pesquisa.in.gov.br/x",
      },
    ]);
    expect(applyDeadlineUpdate({ ...listed, ...next }, update)).toBeNull(); // same act again
    expect(applyDeadlineUpdate({ ...listed, closes_at: "2027-02-20" }, update)).toBeNull(); // nothing changes
    expect(describeDeadlineChange(next.deadline_changes[0])).toBe("Inscrições prorrogadas no Diário Oficial de 12/01/2027 (antes: até 04/02/2027)");
  });

  it("reads only well-formed stored changes", () => {
    expect(readDeadlineChanges([{ actId: "1" }, "x", null])).toEqual([]);
    expect(readDeadlineChanges(null)).toEqual([]);
  });
});
