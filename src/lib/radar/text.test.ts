import { describe, expect, it } from "vitest";
import {
  bancaFromText,
  educationFromText,
  htmlToText,
  isConcursoOpening,
  maxMoney,
  notOpeningReason,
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

  it("reads pay tables of the Diário Oficial", () => {
    const table = "Cargo\nRemuneração Inicial*\nTotal de Vagas\nAuditor-Fiscal da Receita Federal do Brasil\nNível Superior\nR$ 22.921,71\n30\nAnalista-Tributário\nR$ 12.735,99\n116\n4.1.1. A taxa de inscrição será de R$ 230,00.";
    expect(salaryFromNotice(table)).toEqual({ max: 22921.71, text: "até R$ 22.921,71" });
    const bare = "Vencimento básico (R$)\nTitulação\nRetribuição por Titulação (R$)\nRemuneração (R$)\n6.397,19\nDoutorado\n7.356,77\n13.753,96";
    expect(salaryFromNotice(bare)?.max).toBe(13753.96);
    expect(salaryFromNotice("Lei nº 12.772, de 2012, que trata da remuneração dos docentes")).toBeNull();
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

  it("reads the phrasings of real notices", () => {
    expect(
      registrationPeriod("4.1. As inscrições para o concurso público estarão abertas no dia 21 de dezembro de 2026 até o dia 04 de fevereiro de 2027."),
    ).toEqual({ opensAt: "2026-12-21", closesAt: "2027-02-04" });
    expect(registrationPeriod("torna público que, no período de 25/01/2027 a 24/02/2027, estarão abertas as inscrições do Concurso")).toEqual({
      opensAt: "2027-01-25",
      closesAt: "2027-02-24",
    });
    expect(
      registrationPeriod(
        "5.2. As inscrições serão feitas em https://selecao.exemplo.br, iniciando-se às 08 horas do dia 14/01/2027 e encerrando-se às 16 horas do dia 28/01/2027.",
      ),
    ).toEqual({ opensAt: "2027-01-14", closesAt: "2027-01-28" });
  });

  it("reads schedule rows and skips the fee exemption", () => {
    const schedule = "Evento\nData / Período\nSolicitação de isenção da taxa de inscrição\n21/12/2026 a 05/01/2027\nPeríodo de inscrições\n21/12/2026 a 04/02/2027";
    expect(registrationPeriod(schedule)).toEqual({ opensAt: "2026-12-21", closesAt: "2027-02-04" });
    const joint = "Atividade\nPeríodo de solicitação de inscrições e de isenção da taxa de inscrição\n28/12/2026 a 25/1/2027\nDas 10 horas do primeiro dia às 18 horas do último dia";
    expect(registrationPeriod(joint)).toEqual({ opensAt: "2026-12-28", closesAt: "2027-01-25" });
  });

  it("ignores fee deadlines and the fallback period", () => {
    expect(registrationPeriod("O pagamento da taxa de inscrição deverá ser efetuado até o dia 05/02/2027.")).toEqual({ opensAt: null, closesAt: null });
    expect(
      registrationPeriod("restando desertas as inscrições, será aberto novo período de inscrições das 08h00min do dia 11/02/2027 às 16h00min do dia 18/02/2027"),
    ).toEqual({ opensAt: null, closesAt: null });
  });

  it("counts days from the publication and rolls a year-less period over", () => {
    expect(registrationPeriod("Período e Horário de Inscrição:\nAté 60 (sessenta) dias a partir da publicação deste Edital", 2026, "2026-12-21")).toEqual({
      opensAt: "2026-12-21",
      closesAt: "2027-02-19",
    });
    expect(registrationPeriod("Inscrições: de 5 a 30 de janeiro.", 2026, "2026-12-18")).toEqual({ opensAt: "2027-01-05", closesAt: "2027-01-30" });
    expect(registrationPeriod("Inscrições de 01/03/2026 a 31/03/2026.", 2026, "2026-12-18")).toEqual({ opensAt: null, closesAt: null });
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

  it("tells openings from other acts about a concurso", () => {
    const opening = "O Subsecretário torna pública a realização de concurso público para provimento de 146 vagas. 4. DAS INSCRIÇÕES";
    expect(notOpeningReason("Edital\nEDITAL Nº 1, DE 17 DE DEZEMBRO DE 2026", opening, 2026)).toBeNull();
    expect(notOpeningReason("EDITAL Nº 21", "O Diretor-Presidente torna pública a prorrogação do prazo de validade do concurso público…")).toBe("act");
    expect(notOpeningReason("EDITAL Nº 360", "resolve:\nI - RETIFICAR o resultado da primeira etapa do concurso público")).toBe("act");
    expect(notOpeningReason("CONCURSO PÚBLICO PARA O CARGO DE JUIZ - INCLUSÃO SUB JUDICE", opening)).toBe("heading");
    expect(notOpeningReason("CONCURSO PÚBLICO PARA PROVIMENTO DE CARGOS DE AUDITOR-FISCAL - 2014", opening, 2026)).toBe("old contest");
    expect(notOpeningReason("CONCURSO PÚBLICO DE SELEÇÃO E ADMISSÃO (CURSOS DE MESTRADO E DOUTORADO)", opening)).toBe("not a job");
    expect(
      notOpeningReason("EDITAL Nº 12", "resolve: Art. 1º Fixar as regras de lotação dos candidatos aprovados no Concurso Público Nacional Unificado."),
    ).not.toBeNull();
    expect(isConcursoOpening("EDITAL Nº 8", "torna pública a abertura de inscrições para o Processo Seletivo Simplificado de Professor Substituto")).toBe(false);
  });

  it("does not take a professor's requirements for a course selection", () => {
    const body =
      "torna público que será realizado concurso público de provas e títulos. Inscrições pela internet.\nQualificação Mínima Exigida\nGraduação em Medicina, Residência Médica em Cardiologia e Doutorado em Ciências da Saúde";
    expect(notOpeningReason("COMPLEMENTAR AO EDITAL Nº 206/2026 - CONCURSO PÚBLICO PARA PROFESSOR(A) EFETIVO(A)", body, 2026)).toBeNull();
  });

  it("reads vacancies", () => {
    expect(vacanciesFromText("serão oferecidas 12 (doze) vagas")).toBe("12 vagas");
    expect(vacanciesFromText("1 (uma) vaga para o cargo")).toBe("1 vaga");
    expect(vacanciesFromText("formação de cadastro reserva")).toBe("cadastro de reserva");
    expect(vacanciesFromText("sem número")).toBeNull();
    expect(vacanciesFromText("Total de vagas\n1 (uma)")).toBe("1 vaga");
    expect(vacanciesFromText("5% das vagas serão reservadas; 20 vagas reservadas para pessoas negras")).toBeNull();
  });

  it("reads role names", () => {
    expect(rolesFromNotice("Concurso Público para o cargo de Analista Judiciário, nível superior.")).toEqual(["Analista Judiciário"]);
    expect(rolesFromNotice("para os cargos de Técnico em Assuntos Educacionais e Assistente em Administração.")).toEqual([
      "Técnico em Assuntos Educacionais",
      "Assistente em Administração",
    ]);
    expect(rolesFromNotice("cargo de provimento efetivo")).toEqual([]);
  });

  it("keeps sentence fragments out of role names", () => {
    expect(
      rolesFromNotice("CONCURSO PÚBLICO PARA O PROVIMENTO DE VAGAS EM CARGOS DE ESPECIALISTA EM REGULAÇÃO DE PROTEÇÃO DE DADOS\nO Diretor-Presidente da Agência…"),
    ).toEqual(["Especialista em Regulação de Proteção de Dados"]);
    expect(rolesFromNotice("provimento de cargos de Professor do Magistério Superior as atividades relacionadas ao ensino")).toEqual([
      "Professor do Magistério Superior",
    ]);
    expect(rolesFromNotice("Cargos de Magistério Federal com a seguinte composição")).toEqual([]);
    expect(rolesFromNotice("taxa de R$ 230,00 para o cargo de Auditor-Fiscal e R$ 130,00 para o cargo de Analista-Tributário.")).toEqual([
      "Auditor-Fiscal",
      "Analista-Tributário",
    ]);
  });

  it("splits lists of posts but not a single long name", () => {
    expect(rolesFromNotice("sendo 30 vagas de Auditor-Fiscal da Receita Federal e 116 vagas de Analista-Tributário da Receita Federal.")).toEqual([
      "Auditor-Fiscal da Receita Federal",
      "Analista-Tributário da Receita Federal",
    ]);
    expect(rolesFromNotice("EM CARGOS DE ANALISTA JUDICIÁRIO E DE TÉCNICO JUDICIÁRIO")).toEqual(["Analista Judiciário", "Técnico Judiciário"]);
    expect(rolesFromNotice("para o cargo de Especialista em Financiamento e Execução de Programas e Projetos Educacionais.")).toEqual([
      "Especialista em Financiamento e Execução de Programas e Projetos Educacionais",
    ]);
    expect(rolesFromNotice("NO CARGO DE PROFESSOR DO MAGISTÉRIO SUPERIOR E PROFESSOR DO ENSINO BÁSICO, TÉCNICO E TECNOLÓGICO (EBTT)")).toEqual([
      "Professor do Magistério Superior",
      "Professor do Ensino Básico, Técnico e Tecnológico",
    ]);
  });

  it("finds the banca named first", () => {
    expect(bancaFromText("realizado pelo Centro Brasileiro de Pesquisa (Cebraspe)")).toBe("Cebraspe");
    expect(bancaFromText("A Fundação Getulio Vargas (FGV) é a organizadora")).toBe("FGV");
    expect(bancaFromText("organizado pela própria universidade")).toBeNull();
    expect(bancaFromText(`${"edital ".repeat(5000)} Referências: Rio de Janeiro: FGV, 2019.`)).toBeNull();
  });

  it("turns HTML into text", () => {
    expect(htmlToText('<p class="identifica">EDITAL Nº 1</p><p>Inscri&ccedil;&otilde;es &amp; prazos&nbsp;abertos<br>linha</p>')).toBe(
      "EDITAL Nº 1\nInscrições & prazos abertos\nlinha",
    );
    expect(htmlToText("<p>A&#231;&#xE3;o</p><script>x()</script>")).toBe("Ação");
  });
});
