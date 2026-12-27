import "server-only";
import { createClient } from "@/lib/supabase/server";
import { signedPdfUrl } from "@/lib/materials/queries";
import { RADAR_PAGE_SIZE, hasTextFilter, matchesText, radarFilterClauses, radarFilterFromStored, radarHref, type RadarFilter } from "./filter";
import { readDeadlineChanges, type DeadlineChange } from "./deadline";
import type { SourceId } from "./item";
import type { Education, Region } from "./text";

export type RadarItem = {
  id: string;
  source: SourceId;
  title: string;
  organization: string | null;
  banca: string | null;
  roles: string[];
  vacancies: string | null;
  salaryText: string | null;
  salaryMax: number | null;
  education: Education[];
  uf: string | null;
  region: Region | null;
  area: string | null;
  opensAt: string | null;
  closesAt: string | null;
  /** Later acts that moved the registration period, oldest first. */
  deadlineChanges: DeadlineChange[];
  deadlineInAnnex: boolean;
  registrationUrl: string | null;
  pageUrl: string | null;
  editalUrl: string | null;
  publishedOn: string | null;
  summary: string | null;
  examId: string | null;
  hidden: boolean;
  /** user_exams.id when the person already has this catalog concurso. */
  myExamId: string | null;
};

const SELECT = `id, source, title, organization, banca, roles, vacancies, salary_text, salary_max, education, uf, region, area,
  opens_at, closes_at, deadline_changes, deadline_in_annex, registration_url, page_url, edital_url, published_on, summary, exam_id, hidden,
  exam:exams!radar_items_exam_id_fkey ( edital_path )`;

// With a text filter the database cannot apply (inside the roles array), this many rows are read and filtered in code.
const TEXT_SCAN_LIMIT = 3000;

type Row = {
  id: string;
  source: string;
  title: string;
  organization: string | null;
  banca: string | null;
  roles: string[];
  vacancies: string | null;
  salary_text: string | null;
  salary_max: number | null;
  education: string[];
  uf: string | null;
  region: string | null;
  area: string | null;
  opens_at: string | null;
  closes_at: string | null;
  deadline_changes: unknown;
  deadline_in_annex: boolean;
  registration_url: string | null;
  page_url: string | null;
  edital_url: string | null;
  published_on: string | null;
  summary: string | null;
  exam_id: string | null;
  hidden: boolean;
  exam: { edital_path: string | null } | null;
};

export async function listRadar(filter: RadarFilter, page: number, today: string): Promise<{ items: RadarItem[]; total: number; capped: boolean }> {
  const supabase = await createClient();
  const textFilter = hasTextFilter(filter);
  let query = supabase.from("radar_items").select(SELECT, { count: textFilter ? undefined : "exact" }).eq("hidden", false);
  for (const clause of radarFilterClauses(filter, today)) query = query.or(clause);
  query = query
    .order("closes_at", { ascending: !filter.all, nullsFirst: false })
    .order("published_on", { ascending: false, nullsFirst: false })
    .order("title");

  const from = (page - 1) * RADAR_PAGE_SIZE;
  let rows: Row[];
  let total: number;
  let capped = false;
  if (textFilter) {
    const { data, error } = await query.range(0, TEXT_SCAN_LIMIT - 1);
    if (error) throw error;
    const matched = (data as unknown as Row[]).filter((row) => matchesText(row, filter));
    capped = (data?.length ?? 0) >= TEXT_SCAN_LIMIT;
    total = matched.length;
    rows = matched.slice(from, from + RADAR_PAGE_SIZE);
  } else {
    const { data, error, count } = await query.range(from, from + RADAR_PAGE_SIZE - 1);
    if (error) throw error;
    rows = data as unknown as Row[];
    total = count ?? rows.length;
  }

  const examIds = rows.flatMap((row) => (row.exam_id ? [row.exam_id] : []));
  const mine = examIds.length
    ? await supabase.from("user_exams").select("id, exam_id").in("exam_id", examIds).order("created_at")
    : { data: [] as { id: string; exam_id: string }[] };
  const myExam = new Map<string, string>();
  for (const row of mine.data ?? []) if (!myExam.has(row.exam_id)) myExam.set(row.exam_id, row.id);

  // The catalog's PDF lives in a private bucket: a short-lived link for the items on this page only.
  const editais = await Promise.all(rows.map((row) => (row.exam?.edital_path ? signedPdfUrl("editais", row.exam.edital_path) : Promise.resolve(null))));

  return {
    total,
    capped,
    items: rows.map((row, index) => ({
      id: row.id,
      source: row.source as SourceId,
      title: row.title,
      organization: row.organization,
      banca: row.banca,
      roles: row.roles,
      vacancies: row.vacancies,
      salaryText: row.salary_text,
      salaryMax: row.salary_max,
      education: row.education as Education[],
      uf: row.uf,
      region: row.region as Region | null,
      area: row.area,
      opensAt: row.opens_at,
      closesAt: row.closes_at,
      deadlineChanges: readDeadlineChanges(row.deadline_changes),
      deadlineInAnnex: row.deadline_in_annex,
      registrationUrl: row.registration_url,
      pageUrl: row.page_url,
      editalUrl: row.edital_url ?? editais[index],
      publishedOn: row.published_on,
      summary: row.summary,
      examId: row.exam_id,
      hidden: row.hidden,
      myExamId: row.exam_id ? (myExam.get(row.exam_id) ?? null) : null,
    })),
  };
}

export type RadarSourceState = {
  source: SourceId;
  label: string;
  url: string | null;
  lastRunAt: string | null;
  lastOkAt: string | null;
  lastError: string | null;
  itemCount: number;
};

export async function listRadarSources(): Promise<RadarSourceState[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("radar_sources").select("source, label, url, last_run_at, last_ok_at, last_error, item_count").order("source");
  if (error) throw error;
  return data.map((row) => ({
    source: row.source as SourceId,
    label: row.label,
    url: row.url,
    lastRunAt: row.last_run_at,
    lastOkAt: row.last_ok_at,
    lastError: row.last_error,
    itemCount: row.item_count,
  }));
}

/** One item, for prefilling "Cadastrar concurso" from the Radar. */
export async function getRadarItem(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("radar_items")
    .select("id, title, organization, banca, roles, vacancies, salary_text, closes_at, page_url, exam_id")
    .eq("id", id)
    .maybeSingle();
  return data;
}

export async function pendingCatalogRequestCount(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("exam_publication_requests").select("id", { count: "exact", head: true }).eq("status", "pending");
  return count ?? 0;
}

export type SavedRadarFilter = { id: string; name: string; notify: boolean; filter: RadarFilter; href: string };

export async function listSavedRadarFilters(): Promise<SavedRadarFilter[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("radar_saved_filters").select("id, name, notify, filter").order("created_at");
  if (error) throw error;
  return data.map((row) => {
    const filter = radarFilterFromStored(row.filter);
    return { id: row.id, name: row.name, notify: row.notify, filter, href: radarHref(filter) };
  });
}
