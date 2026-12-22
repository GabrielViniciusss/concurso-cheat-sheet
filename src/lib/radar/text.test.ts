import { describe, expect, it } from "vitest";
import {
  bancaFromText,
  educationFromText,
  htmlToText,
  isConcursoOpening,
  maxMoney,
  normalizeUf,
  parseDate,
  parseMoney,
  regionFromText,
  registrationPeriod,
  rolesFromNotice,
  salaryFromNotice,
  ufFromText,
  ufToRegion,
  vacanciesFromText,
} from "./text";

describe("places", () => {
  it("maps UF to region", () => {
    expect(ufToRegion("PE")).toBe("nordeste");
    expect(ufToRegion("df")).toBe("centro-oeste");
    expect(ufToRegion("XX")).toBeNull();
    expect(ufToRegion(null)).toBeNull();
  });

  it("normalizes UF codes and state names", () => {
    expect(normalizeUf("pe")).toBe("PE");
    expect(normalizeUf("São Paulo")).toBe("SP");
    expect(normalizeUf("Brasil")).toBeNull();
    expect(normalizeUf("ZZ")).toBeNull();
  });

  it("finds a state in a title or órgão", () => {
    expect(ufFromText("Prefeitura de Olinda/PE")).toBe("PE");
    expect(ufFromText("Câmara Municipal de Natal (RN)")).toBe("RN");
    expect(ufFromText("Universidade Federal de Pernambuco")).toBe("PE");
    expect(ufFromText("Tribunal de Justiça do Estado do Mato Grosso do Sul")).toBe("MS");
    expect(ufFromText("Universidade Federal do Pará")).toBe("PA");
    expect(ufFromText("Concurso para Analista - TI")).toBeNull();
    expect(ufFromText("Polícia Federal")).toBeNull();
  });

  it("reads a region", () => {
    expect(regionFromText("Sudeste")).toBe("sudeste");
    expect(regionFromText("Centro Oeste")).toBe("centro-oeste");
    expect(regionFromText("nacional")).toBe("nacional");
    expect(regionFromText("Europa")).toBeNull();
  });
});

describe("money", () => {
  it("parses Brazilian amounts", () => {
    expect(parseMoney("R$ 13.994,78")).toBe(13994.78);
    expect(parseMoney("até R$ 5 mil")).toBe(5000);
    expect(parseMoney("R$1.200")).toBe(1200);
    expect(parseMoney("sem valor")).toBeNull();
  });

  it("takes the highest amount", () => {
    expect(maxMoney("1.200 vagas com salários de R$ 2.500,00 a R$ 13.994,78")).toBe(13994.78);
    expect(maxMoney(null)).toBeNull();
  });

  it("keeps the registration fee out of the pay", () => {
    const text = "A taxa de inscrição é de R$ 150,00. A remuneração inicial é de R$ 9.000,00 e o vencimento básico de R$ 4.500,00.";
    expect(salaryFromNotice(text)).toEqual({ max: 9000, text: "até R$ 9.000,00" });
    expect(salaryFromNotice("Valor da inscrição: R$ 120,00")).toBeNull();
  });
});

describe("education", () => {
  it("reads levels from a notice", () => {
    expect(educationFromText("Cargos de nível superior e de nível médio")).toEqual(["medio", "superior"]);
    expect(educationFromText("exige diploma de graduação em Direito")).toEqual(["superior"]);
    expect(educationFromText("Ensino Fundamental completo")).toEqual(["fundamental"]);
    expect(educationFromText("um texto qualquer superior")).toEqual([]);
  });

  it("accepts bare words in a field about education", () => {
    expect(educationFromText("Médio, Superior", true)).toEqual(["medio", "superior"]);
  });
});

describe("dates", () => {
  it("parses the usual formats", () => {
    expect(parseDate("05/01/2027")).toBe("2027-01-05");
    expect(parseDate("5/1/27")).toBe("2027-01-05");
    expect(parseDate("2027-01-05")).toBe("2027-01-05");
    expect(parseDate("2027-01-05T10:00:00Z")).toBe("2027-01-05");
    expect(parseDate("1º de março de 2027")).toBe("2027-03-01");
    expect(parseDate("05/01", 2027)).toBe("2027-01-05");
    expect(parseDate("05/01")).toBeNull();
    expect(parseDate("31/02/2027")).toBeNull();
    expect(parseDate("amanhã")).toBeNull();
    expect(parseDate(null)).toBeNull();
  });

  it("finds the registration period", () => {
    expect(registrationPeriod("As inscrições serão realizadas no período de 05/01/2027 a 04/02/2027, pela internet.")).toEqual({
      opensAt: "2027-01-05",
      closesAt: "2027-02-04",
    });
    expect(registrationPeriod("Inscrições: de 5 a 30 de janeiro de 2027.")).toEqual({ opensAt: "2027-01-05", closesAt: "2027-01-30" });
    expect(
      registrationPeriod("As inscrições estarão abertas das 10h do dia 5 de janeiro de 2027 às 23h59 do dia 4 de fevereiro de 2027"),
    ).toEqual({ opensAt: "2027-01-05", closesAt: "2027-02-04" });
    expect(registrationPeriod("inscrições de 10/01 a 20/01/2027")).toEqual({ opensAt: "2027-01-10", closesAt: "2027-01-20" });
    expect(registrationPeriod("As inscrições poderão ser feitas até o dia 15/03/2027.")).toEqual({ opensAt: null, closesAt: "2027-03-15" });
    expect(registrationPeriod("inscrições de 10 a 20 de janeiro", 2027)).toEqual({ opensAt: "2027-01-10", closesAt: "2027-01-20" });
  });

  it("skips a first mention without dates", () => {
    const text = "A taxa de inscrição é de R$ 100,00. ... As inscrições ocorrerão de 01/02/2027 a 28/02/2027.";
    expect(registrationPeriod(text).closesAt).toBe("2027-02-28");
  });

  it("returns nothing without a period", () => {
    expect(registrationPeriod("Resultado final do concurso.")).toEqual({ opensAt: null, closesAt: null });
  });
});

describe("notices", () => {
  it("recognizes an opening notice", () => {
    expect(
      isConcursoOpening(
        "EDITAL Nº 1, DE 2 DE JANEIRO DE 2027",
        "O Reitor torna pública a abertura de inscrições para o Concurso Público de provas e títulos...",
      ),
    ).toBe(true);
  });

  it("skips results, calls and corrections", () => {
    expect(isConcursoOpening("EDITAL Nº 5 - RESULTADO FINAL", "Concurso Público ... inscrições")).toBe(false);
    expect(isConcursoOpening("EDITAL DE RETIFICAÇÃO Nº 2", "Concurso Público ... inscrições")).toBe(false);
    expect(isConcursoOpening("EDITAL Nº 9", "Torna público o resultado do Concurso Público ... inscrições")).toBe(false);
    expect(isConcursoOpening("PORTARIA Nº 3", "Nomear o candidato aprovado")).toBe(false);
    expect(isConcursoOpening("EDITAL Nº 3", "Concurso Público para professor. Cronograma.")).toBe(false);
  });

  it("reads vacancies", () => {
    expect(vacanciesFromText("serão oferecidas 12 (doze) vagas")).toBe("12 vagas");
    expect(vacanciesFromText("1 (uma) vaga para o cargo")).toBe("1 vaga");
    expect(vacanciesFromText("formação de cadastro reserva")).toBe("cadastro de reserva");
    expect(vacanciesFromText("sem número")).toBeNull();
  });

  it("reads role names", () => {
    expect(rolesFromNotice("Concurso Público para o cargo de Analista Judiciário, nível superior.")).toEqual(["Analista Judiciário"]);
    expect(rolesFromNotice("para os cargos de Técnico em Assuntos Educacionais e Assistente em Administração.")).toEqual([
      "Técnico em Assuntos Educacionais",
      "Assistente em Administração",
    ]);
    expect(rolesFromNotice("cargo de provimento efetivo")).toEqual([]);
  });

  it("finds the banca named first", () => {
    expect(bancaFromText("realizado pelo Centro Brasileiro de Pesquisa (Cebraspe)")).toBe("Cebraspe");
    expect(bancaFromText("A Fundação Getulio Vargas (FGV) é a organizadora")).toBe("FGV");
    expect(bancaFromText("organizado pela própria universidade")).toBeNull();
  });

  it("turns HTML into text", () => {
    expect(htmlToText('<p class="identifica">EDITAL Nº 1</p><p>Inscri&ccedil;&otilde;es &amp; prazos&nbsp;abertos<br>linha</p>')).toBe(
      "EDITAL Nº 1\nInscrições & prazos abertos\nlinha",
    );
    expect(htmlToText("<p>A&#231;&#xE3;o</p><script>x()</script>")).toBe("Ação");
  });
});
