import "server-only";
import { siteConfig } from "@/config/site";
import { todayIn } from "@/lib/dates";
import { hasTextFilter, matchesText, radarFilterClauses, radarFilterFromStored } from "@/lib/radar/filter";
import { BRASILIA, type AdminClient } from "@/lib/radar/source";
import { isValidTimezone } from "@/lib/timezones";
import {
  READ_NOTICE_RETENTION_DAYS,
  dateReminders,
  radarMatchNotice,
  radarMatchWindow,
  reminderDateRange,
  type NoticeInput,
} from "./daily";

// The daily run of /api/cron/avisos: date reminders, new Radar items for saved filters and cleanup of old read
// notices. Every notice goes through public.notify(), which ignores a dedupe key already sent to that person, so
// running twice the same day sends nothing new.

export type DailyNoticesResult = { reminders: number; radarMatches: number; removed: number; errors: string[] };

/** Restricts the run to these people (the integration test; the cron runs for everyone). */
export type DailyNoticesScope = { userIds: string[] };

const CHUNK = 200;
const SEND_BATCH = 20;
// New items per saved filter read in one run (a day of the Radar is far less).
const MATCH_SCAN_LIMIT = 1000;

async function send(admin: AdminClient, notices: NoticeInput[], errors: string[]): Promise<number> {
  let sent = 0;
  for (let i = 0; i < notices.length; i += SEND_BATCH) {
    const results = await Promise.all(
      notices.slice(i, i + SEND_BATCH).map((notice) =>
        admin.rpc("notify", {
          p_user: notice.userId,
          p_kind: notice.kind,
          p_title: notice.title,
          p_body: notice.body,
          p_href: notice.href,
          p_dedupe: notice.dedupe,
        }),
      ),
    );
    for (const { error } of results) {
      if (error) errors.push(`notify: ${error.message}`);
      else sent += 1;
    }
  }
  return sent;
}

function chunks<T>(values: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < values.length; i += CHUNK) out.push(values.slice(i, i + CHUNK));
  return out;
}

async function dateNotices(admin: AdminClient, now: Date, scope?: DailyNoticesScope): Promise<NoticeInput[]> {
  const { from, to } = reminderDateRange(todayIn(BRASILIA, now));
  const exams = await admin
    .from("exams")
    .select("id, title, registration_end, exam_date")
    .or(`and(registration_end.gte.${from},registration_end.lte.${to}),and(exam_date.gte.${from},exam_date.lte.${to})`)
    .range(0, 4999);
  if (exams.error) throw new Error(exams.error.message);
  if (exams.data.length === 0) return [];
  const examById = new Map(exams.data.map((exam) => [exam.id, exam]));

  const userExams: { id: string; user_id: string; exam_id: string }[] = [];
  for (const ids of chunks([...examById.keys()])) {
    let query = admin.from("user_exams").select("id, user_id, exam_id").in("exam_id", ids);
    if (scope) query = query.in("user_id", scope.userIds);
    const { data, error } = await query.range(0, 9999);
    if (error) throw new Error(error.message);
    userExams.push(...data);
  }

  const timezoneOf = new Map<string, string>();
  for (const ids of chunks([...new Set(userExams.map((row) => row.user_id))])) {
    const { data, error } = await admin.from("profiles").select("id, timezone").in("id", ids);
    if (error) throw new Error(error.message);
    for (const profile of data) if (profile.timezone && isValidTimezone(profile.timezone)) timezoneOf.set(profile.id, profile.timezone);
  }

  return userExams.flatMap((row) => {
    const exam = examById.get(row.exam_id)!;
    const today = todayIn(timezoneOf.get(row.user_id) ?? siteConfig.defaultTimezone, now);
    return dateReminders(
      { userExamId: row.id, userId: row.user_id, title: exam.title, registrationEnd: exam.registration_end, examDate: exam.exam_date },
      today,
    );
  });
}

async function radarNotices(admin: AdminClient, now: Date, scope?: DailyNoticesScope): Promise<NoticeInput[]> {
  const window = radarMatchWindow(now);
  const fresh = await admin
    .from("radar_items")
    .select("id", { count: "exact", head: true })
    .eq("hidden", false)
    .gte("first_seen_at", window.from)
    .lt("first_seen_at", window.to);
  if (fresh.error) throw new Error(fresh.error.message);
  if (!fresh.count) return [];

  let filtersQuery = admin.from("radar_saved_filters").select("id, user_id, name, filter").eq("notify", true);
  if (scope) filtersQuery = filtersQuery.in("user_id", scope.userIds);
  const filters = await filtersQuery.order("created_at").range(0, 9999);
  if (filters.error) throw new Error(filters.error.message);

  const today = todayIn(BRASILIA, now);
  const notices: NoticeInput[] = [];
  for (const row of filters.data) {
    const filter = radarFilterFromStored(row.filter);
    let query = admin
      .from("radar_items")
      .select("title, organization, banca, roles, area")
      .eq("hidden", false)
      .gte("first_seen_at", window.from)
      .lt("first_seen_at", window.to);
    for (const clause of radarFilterClauses(filter, today)) query = query.or(clause);
    const { data, error } = await query.order("closes_at", { ascending: true, nullsFirst: false }).range(0, MATCH_SCAN_LIMIT - 1);
    if (error) throw new Error(error.message);
    const matched = hasTextFilter(filter) ? data.filter((item) => matchesText(item, filter)) : data;
    const notice = radarMatchNotice({ id: row.id, userId: row.user_id, name: row.name, filter }, matched.map((item) => item.title), window.day);
    if (notice) notices.push(notice);
  }
  return notices;
}

async function removeOldRead(admin: AdminClient, now: Date, scope?: DailyNoticesScope): Promise<number> {
  const cutoff = new Date(now.getTime() - READ_NOTICE_RETENTION_DAYS * 86_400_000).toISOString();
  let query = admin.from("notifications").delete({ count: "exact" }).not("read_at", "is", null).lt("created_at", cutoff);
  if (scope) query = query.in("user_id", scope.userIds);
  const { error, count } = await query;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function runDailyNotices(admin: AdminClient, now: Date, scope?: DailyNoticesScope): Promise<DailyNoticesResult> {
  const result: DailyNoticesResult = { reminders: 0, radarMatches: 0, removed: 0, errors: [] };
  // Each part on its own: a failure in one still lets the others run.
  try {
    result.reminders = await send(admin, await dateNotices(admin, now, scope), result.errors);
  } catch (error) {
    result.errors.push(`reminders: ${error instanceof Error ? error.message : String(error)}`);
  }
  try {
    result.radarMatches = await send(admin, await radarNotices(admin, now, scope), result.errors);
  } catch (error) {
    result.errors.push(`radar: ${error instanceof Error ? error.message : String(error)}`);
  }
  try {
    result.removed = await removeOldRead(admin, now, scope);
  } catch (error) {
    result.errors.push(`cleanup: ${error instanceof Error ? error.message : String(error)}`);
  }
  return result;
}
