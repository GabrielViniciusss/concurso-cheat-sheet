// PCI Concursos item → Radar item. Pure (only the type comes from the client), unit-tested with a fixture object: the
// PCI is never called in tests (its terms need written authorization, decision 0011). The date format inside `datas`
// was never seen live, so every date goes through the tolerant parser.

import type { PciConcurso } from "@/lib/pci/client";
import type { RadarItemInput } from "./item";
import { educationFromText, maxMoney, normalizeUf, parseDate, regionFromText, registrationPeriod, ufToRegion, vacanciesFromText } from "./text";

export function pciItem(concurso: PciConcurso, now: Date): RadarItemInput {
  const year = now.getUTCFullYear();
  const uf = normalizeUf(concurso.uf);
  const fromText = concurso.datas?.texto ? registrationPeriod(`inscrições ${concurso.datas.texto}`, year) : null;
  const closesAt = parseDate(concurso.datas?.fim, year) ?? fromText?.closesAt ?? null;
  const opensAt = parseDate(concurso.datas?.inicio, year) ?? fromText?.opensAt ?? null;
  const link = concurso.noticia?.link ?? null;
  return {
    externalId: concurso.id,
    title: concurso.titulo,
    roles: concurso.cargos ?? [],
    vacancies: concurso.vagas_salario ? (vacanciesFromText(concurso.vagas_salario) ?? concurso.vagas_salario) : null,
    salaryText: concurso.vagas_salario ?? null,
    salaryMax: maxMoney(concurso.vagas_salario),
    education: educationFromText(concurso.formacao, true),
    uf,
    region: regionFromText(concurso.regiao) ?? ufToRegion(uf),
    opensAt,
    closesAt,
    pageUrl: link && /^https?:\/\//i.test(link) ? link : null,
    summary: concurso.noticia?.titulo ?? concurso.datas?.texto ?? null,
  };
}
