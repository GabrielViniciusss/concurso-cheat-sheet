// A public concurso of the site's catalog → Radar item. Pure: unit-tested in catalog-map.test.ts.

import type { RadarItemInput } from "./item";
import { educationFromText, maxMoney, ufFromText, ufToRegion } from "./text";

export type CatalogExam = {
  id: string;
  title: string;
  organization: string | null;
  official_url: string | null;
  registration_end: string | null;
  exam_date: string | null;
  banca: { name: string } | null;
  roles: { name: string; vacancies: string | null; salary: string | null; position: number }[];
};

function perRole(roles: CatalogExam["roles"], pick: (role: CatalogExam["roles"][number]) => string | null): string | null {
  const values = roles.flatMap((role) => {
    const value = pick(role);
    return value ? [roles.length === 1 ? value : `${role.name}: ${value}`] : [];
  });
  return values.length > 0 ? values.join("; ") : null;
}

export function catalogItem(exam: CatalogExam): RadarItemInput {
  const roles = [...exam.roles].sort((a, b) => a.position - b.position);
  const uf = ufFromText(`${exam.title} ${exam.organization ?? ""}`);
  const salaries = roles.map((role) => maxMoney(role.salary)).filter((value): value is number => value !== null);
  return {
    externalId: exam.id,
    title: exam.title,
    organization: exam.organization,
    banca: exam.banca?.name ?? null,
    roles: roles.map((role) => role.name),
    vacancies: perRole(roles, (role) => role.vacancies),
    salaryText: perRole(roles, (role) => role.salary),
    salaryMax: salaries.length > 0 ? Math.max(...salaries) : null,
    education: educationFromText(roles.map((role) => role.name).join(" ")),
    uf,
    region: ufToRegion(uf),
    closesAt: exam.registration_end,
    pageUrl: exam.official_url,
    examId: exam.id,
  };
}
