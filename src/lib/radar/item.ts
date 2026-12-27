// What a Radar source hands to the sync, and how it is checked and clipped to the database limits before the upsert
// (migration 20261226100000_radar_and_catalog_requests.sql). Pure: unit-tested in item.test.ts.

import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { EDUCATION_LEVELS, REGIONS, squash, type Education, type Region } from "./text";

export const SOURCE_IDS = ["catalog", "dou", "pci"] as const;
export type SourceId = (typeof SOURCE_IDS)[number];

export type RadarItemInput = {
  externalId: string;
  title: string;
  organization?: string | null;
  banca?: string | null;
  roles?: string[];
  vacancies?: string | null;
  salaryText?: string | null;
  salaryMax?: number | null;
  education?: Education[];
  uf?: string | null;
  region?: Region | null;
  area?: string | null;
  opensAt?: string | null;
  closesAt?: string | null;
  /** The notice sends the registration period to an annex the source does not carry. */
  deadlineInAnnex?: boolean;
  registrationUrl?: string | null;
  pageUrl?: string | null;
  editalUrl?: string | null;
  publishedOn?: string | null;
  summary?: string | null;
  examId?: string | null;
};

const text = (max: number) =>
  z
    .string()
    .nullish()
    .transform((value) => {
      const clean = squash(value ?? "");
      return clean === "" ? null : clean.slice(0, max);
    });

const url = z
  .string()
  .nullish()
  .transform((value) => {
    const clean = (value ?? "").trim();
    return /^https?:\/\/\S+$/i.test(clean) && clean.length <= 2000 ? clean : null;
  });

const date = z
  .string()
  .nullish()
  .transform((value) => (value && isIsoDate(value) ? value : null));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const radarItemSchema = z.object({
  externalId: z.string().trim().min(1).max(200),
  title: z
    .string()
    .transform((value) => squash(value).slice(0, 300))
    .pipe(z.string().min(1)),
  organization: text(300),
  banca: text(120),
  roles: z
    .array(z.string())
    .optional()
    .transform((roles) => [...new Set((roles ?? []).map((role) => squash(role).slice(0, 300)).filter(Boolean))].slice(0, 200)),
  vacancies: text(500),
  salaryText: text(500),
  salaryMax: z
    .number()
    .nullish()
    .transform((value) => (value != null && Number.isFinite(value) && value >= 0 && value < 1e10 ? Math.round(value * 100) / 100 : null)),
  education: z
    .array(z.string())
    .optional()
    .transform((levels) => EDUCATION_LEVELS.filter((level) => (levels ?? []).includes(level))),
  uf: z
    .string()
    .nullish()
    .transform((value) => (value && /^[A-Z]{2}$/.test(value) ? value : null)),
  region: z
    .string()
    .nullish()
    .transform((value) => ((REGIONS as readonly string[]).includes(value ?? "") ? (value as Region) : null)),
  area: text(120),
  opensAt: date,
  closesAt: date,
  deadlineInAnnex: z.boolean().optional().transform((value) => value ?? false),
  registrationUrl: url,
  pageUrl: url,
  editalUrl: url,
  publishedOn: date,
  summary: text(4000),
  examId: z
    .string()
    .nullish()
    .transform((value) => (value && UUID.test(value) ? value : null)),
});

/** A row of `radar_items` as the sync writes it (never `hidden`, which only an admin changes). */
export type RadarItemRow = {
  source: SourceId;
  external_id: string;
  title: string;
  organization: string | null;
  banca: string | null;
  roles: string[];
  vacancies: string | null;
  salary_text: string | null;
  salary_max: number | null;
  education: Education[];
  uf: string | null;
  region: Region | null;
  area: string | null;
  opens_at: string | null;
  closes_at: string | null;
  deadline_in_annex: boolean;
  registration_url: string | null;
  page_url: string | null;
  edital_url: string | null;
  published_on: string | null;
  summary: string | null;
  exam_id: string | null;
};

/** Checks every item; the ones that cannot be saved (no title, no id) are dropped and counted. */
export function toRows(source: SourceId, items: RadarItemInput[]): { rows: RadarItemRow[]; dropped: number } {
  const byId = new Map<string, RadarItemRow>();
  let dropped = 0;
  for (const item of items) {
    const parsed = radarItemSchema.safeParse(item);
    if (!parsed.success) {
      dropped++;
      continue;
    }
    const v = parsed.data;
    const opensAt = v.opensAt && v.closesAt && v.opensAt > v.closesAt ? null : v.opensAt;
    byId.set(v.externalId, {
      source,
      external_id: v.externalId,
      title: v.title,
      organization: v.organization,
      banca: v.banca,
      roles: v.roles,
      vacancies: v.vacancies,
      salary_text: v.salaryText,
      salary_max: v.salaryMax,
      education: v.education,
      uf: v.uf,
      region: v.region,
      area: v.area,
      opens_at: opensAt,
      closes_at: v.closesAt,
      deadline_in_annex: v.deadlineInAnnex && !v.closesAt,
      registration_url: v.registrationUrl,
      page_url: v.pageUrl,
      edital_url: v.editalUrl,
      published_on: v.publishedOn,
      summary: v.summary,
      exam_id: v.examId,
    });
  }
  return { rows: [...byId.values()], dropped };
}
