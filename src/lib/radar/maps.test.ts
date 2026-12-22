import { describe, expect, it } from "vitest";
import { catalogItem } from "./catalog-map";
import { pciItem } from "./pci-map";

describe("PCI mapping (fixture, never the live service)", () => {
  const now = new Date("2026-12-22T12:00:00Z");

  it("maps the fields the MCP returns", () => {
    const item = pciItem(
      {
        id: "123",
        titulo: "Prefeitura de Olinda - PE",
        cargos: ["Professor", "Agente Administrativo"],
        vagas_salario: "45 vagas até R$ 4.200,00",
        formacao: "Médio, Superior",
        regiao: "Nordeste",
        uf: "pe",
        datas: { inicio: "05/01/2027", fim: "2027-02-04", texto: null, aberto: true },
        noticia: { link: "https://www.pciconcursos.com.br/noticias/x", titulo: "Prefeitura abre 45 vagas" },
      },
      now,
    );
    expect(item).toMatchObject({
      externalId: "123",
      roles: ["Professor", "Agente Administrativo"],
      vacancies: "45 vagas",
      salaryMax: 4200,
      education: ["medio", "superior"],
      uf: "PE",
      region: "nordeste",
      opensAt: "2027-01-05",
      closesAt: "2027-02-04",
      pageUrl: "https://www.pciconcursos.com.br/noticias/x",
    });
  });

  it("falls back to the date text and tolerates missing fields", () => {
    const item = pciItem({ id: "9", titulo: "Câmara", datas: { texto: "até 10/01/2027" } }, now);
    expect(item).toMatchObject({ closesAt: "2027-01-10", opensAt: null, uf: null, region: null, roles: [], pageUrl: null });
  });
});

describe("catalog mapping", () => {
  it("maps a public concurso", () => {
    const item = catalogItem({
      id: "0b6c3c1e-2f0a-4d7e-9a77-1f3c2b4a5d6e",
      title: "TJPE 2027",
      organization: "Tribunal de Justiça de Pernambuco",
      official_url: "https://example.com/tjpe",
      registration_end: "2027-02-01",
      exam_date: "2027-04-01",
      banca: { name: "FGV" },
      roles: [
        { name: "Técnico Judiciário", vacancies: "20", salary: "R$ 6.000,00", position: 1 },
        { name: "Analista Judiciário", vacancies: "10", salary: "R$ 10.000,00", position: 0 },
      ],
    });
    expect(item).toMatchObject({
      externalId: "0b6c3c1e-2f0a-4d7e-9a77-1f3c2b4a5d6e",
      examId: "0b6c3c1e-2f0a-4d7e-9a77-1f3c2b4a5d6e",
      banca: "FGV",
      roles: ["Analista Judiciário", "Técnico Judiciário"],
      vacancies: "Analista Judiciário: 10; Técnico Judiciário: 20",
      salaryMax: 10000,
      uf: "PE",
      region: "nordeste",
      closesAt: "2027-02-01",
      pageUrl: "https://example.com/tjpe",
    });
  });
});
