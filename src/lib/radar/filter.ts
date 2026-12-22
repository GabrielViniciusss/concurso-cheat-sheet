// Filters of the Radar page (searchParams ↔ filter) and the labels of each card. Pure: unit-tested in filter.test.ts.

import { daysBetween } from "@/lib/dates";
import { fold, normalizeUf, regionFromText, squash, type Education, type Region } from "./text";
import type { SourceId } from "./item";

export const RADAR_PAGE_SIZE = 30;

export const REGION_LABELS: Record<Region, string> = {
  norte: "Norte",
  nordeste: "Nordeste",
  "centro-oeste": "Centro-Oeste",
  sudeste: "Sudeste",
  sul: "Sul",
  nacional: "Nacional",
};

export const EDUCATION_LABELS: Record<Education, string> = {
  fundamental: "Fundamental",
  medio: "Médio",
  superior: "Superior",
};

export const SOURCE_LABELS: Record<SourceId, string> = {
  catalog: "Catálogo do site",
  dou: "Diário Oficial",
  pci: "PCI Concursos",
};

export type RadarFilter = {
  q?: string;
  uf?: string;
  region?: Region;
  role?: string;
  education?: Education;
  minSalary?: number;
  /** Closed registrations too (default: only open or without a date). */
  all?: boolean;
};

export const RADAR_KEYS = {
  q: "busca",
  uf: "uf",
  region: "regiao",
  role: "cargo",
  education: "escolaridade",
  minSalary: "salario",
  all: "inscricoes",
} as const;

type Params = Record<string, string | string[] | undefined>;

function one(params: Params, key: string): string {
  const value = params[key];
  return squash((Array.isArray(value) ? value[0] : value) ?? "").slice(0, 120);
}

export function parseRadarFilter(params: Params): RadarFilter {
  const filter: RadarFilter = {};
  const q = one(params, RADAR_KEYS.q);
  if (q) filter.q = q;
  const uf = normalizeUf(one(params, RADAR_KEYS.uf));
  if (uf) filter.uf = uf;
  const region = regionFromText(one(params, RADAR_KEYS.region));
  if (region) filter.region = region;
  const role = one(params, RADAR_KEYS.role);
  if (role) filter.role = role;
  const education = one(params, RADAR_KEYS.education);
  if (education === "fundamental" || education === "medio" || education === "superior") filter.education = education;
  const salary = Number(one(params, RADAR_KEYS.minSalary).replace(/\./g, "").replace(",", "."));
  if (Number.isFinite(salary) && salary > 0) filter.minSalary = Math.min(Math.round(salary), 1_000_000);
  if (one(params, RADAR_KEYS.all) === "todas") filter.all = true;
  return filter;
}

export function radarFilterToParams(filter: RadarFilter): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.q) params.set(RADAR_KEYS.q, filter.q);
  if (filter.uf) params.set(RADAR_KEYS.uf, filter.uf);
  if (filter.region) params.set(RADAR_KEYS.region, filter.region);
  if (filter.role) params.set(RADAR_KEYS.role, filter.role);
  if (filter.education) params.set(RADAR_KEYS.education, filter.education);
  if (filter.minSalary) params.set(RADAR_KEYS.minSalary, String(filter.minSalary));
  if (filter.all) params.set(RADAR_KEYS.all, "todas");
  return params;
}

export function radarHref(filter: RadarFilter, page = 1): string {
  const params = radarFilterToParams(filter);
  if (page > 1) params.set("pagina", String(page));
  const query = params.toString();
  return query ? `/radar?${query}` : "/radar";
}

/** Filters besides the default "only open registrations". */
export function activeFilterCount(filter: RadarFilter): number {
  return Object.keys(filter).length;
}

type Searchable = { title: string; organization: string | null; banca: string | null; roles: string[]; area: string | null };

/** Text filters, accent-insensitive: the database cannot search inside the roles array, so this runs in code. */
export function matchesText(item: Searchable, filter: Pick<RadarFilter, "q" | "role">): boolean {
  if (filter.q) {
    const haystack = fold([item.title, item.organization, item.banca, ...item.roles].filter(Boolean).join(" \n "));
    if (!fold(filter.q).split(" ").every((word) => haystack.includes(word))) return false;
  }
  if (filter.role) {
    const haystack = fold([...item.roles, item.area, item.title].filter(Boolean).join(" \n "));
    if (!fold(filter.role).split(" ").every((word) => haystack.includes(word))) return false;
  }
  return true;
}

export type Deadline = { label: string; tone: "open" | "soon" | "closed" | "unknown" };

/** "faltam 12 dias", "encerra hoje", "encerrado" for a registration end date (Brasília day). */
export function deadline(closesAt: string | null, today: string): Deadline {
  if (!closesAt) return { label: "Prazo de inscrição não informado", tone: "unknown" };
  const days = daysBetween(today, closesAt);
  if (days < 0) return { label: "Inscrições encerradas", tone: "closed" };
  if (days === 0) return { label: "Inscrições encerram hoje", tone: "soon" };
  if (days === 1) return { label: "Falta 1 dia para encerrar", tone: "soon" };
  return { label: `Faltam ${days} dias para encerrar`, tone: days <= 7 ? "soon" : "open" };
}

export function truncateList(values: string[], max: number): { shown: string[]; more: number } {
  return { shown: values.slice(0, max), more: Math.max(0, values.length - max) };
}

export function formatBrl(value: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(value);
}
