// Pure rules of the daily notices (registration deadline, exam date, new Radar items for a saved filter) and of how
// a notice's date is shown. The database side is in cron.ts. Unit-tested in daily.test.ts.

import { addDays, daysBetween, formatDate, todayIn } from "@/lib/dates";
import { radarHref, type RadarFilter } from "@/lib/radar/filter";

export const NOTIFICATION_KINDS = [
  "forum_reply",
  "registration_deadline",
  "exam_date",
  "edital_update",
  "new_prior_exam",
  "radar_match",
  "catalog_decision",
  "material_shared",
  "catalog_duplicate",
  "inedita_review",
  "question_proposal",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const KIND_LABELS: Record<NotificationKind, string> = {
  forum_reply: "Fórum",
  registration_deadline: "Inscrições",
  exam_date: "Prova",
  edital_update: "Edital",
  new_prior_exam: "Prova anterior",
  radar_match: "Radar",
  catalog_decision: "Catálogo",
  material_shared: "Material",
  catalog_duplicate: "Catálogo",
  inedita_review: "Inédita",
  question_proposal: "Questão proposta",
};

export function isNotificationKind(value: string): value is NotificationKind {
  return (NOTIFICATION_KINDS as readonly string[]).includes(value);
}

/** One row for public.notify(). */
export type NoticeInput = {
  userId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string;
  dedupe: string;
};

/** Days before the date on which a reminder goes out. */
export const REGISTRATION_REMINDER_DAYS = [3, 0] as const;
export const EXAM_REMINDER_DAYS = [7, 1] as const;

/** Read notices older than this are deleted by the daily run. */
export const READ_NOTICE_RETENTION_DAYS = 90;

export type UserExamDates = {
  userExamId: string;
  userId: string;
  title: string;
  registrationEnd: string | null;
  examDate: string | null;
};

/**
 * Concursos whose dates fall in this range may need a reminder today in some Brazilian time zone: the range is wider
 * than the reminder days on both sides, and each person's own "today" decides (dateReminders).
 */
export function reminderDateRange(today: string): { from: string; to: string } {
  const offsets = [...REGISTRATION_REMINDER_DAYS, ...EXAM_REMINDER_DAYS];
  return { from: addDays(today, Math.min(...offsets) - 1), to: addDays(today, Math.max(...offsets) + 1) };
}

/** The reminders due today (the person's day) for one of their concursos. */
export function dateReminders(exam: UserExamDates, today: string): NoticeInput[] {
  const notices: NoticeInput[] = [];
  const href = `/concursos/${exam.userExamId}`;
  if (exam.registrationEnd) {
    const days = daysBetween(today, exam.registrationEnd);
    if ((REGISTRATION_REMINDER_DAYS as readonly number[]).includes(days)) {
      notices.push({
        userId: exam.userId,
        kind: "registration_deadline",
        title: `${days === 0 ? "Inscrições terminam hoje" : `Inscrições terminam em ${days} dias`}: ${exam.title}`,
        body: days === 0 ? "Hoje é o último dia para se inscrever." : `As inscrições vão até ${formatDate(exam.registrationEnd)}.`,
        href,
        dedupe: `registration_deadline:${exam.userExamId}:${exam.registrationEnd}:${days}`,
      });
    }
  }
  if (exam.examDate) {
    const days = daysBetween(today, exam.examDate);
    if ((EXAM_REMINDER_DAYS as readonly number[]).includes(days)) {
      notices.push({
        userId: exam.userId,
        kind: "exam_date",
        title: `${days === 1 ? "A prova é amanhã" : `Prova em ${days} dias`}: ${exam.title}`,
        body: days === 1 ? `Prova em ${formatDate(exam.examDate)}. Boa prova!` : `A prova é em ${formatDate(exam.examDate)}.`,
        href,
        dedupe: `exam_date:${exam.userExamId}:${exam.examDate}:${days}`,
      });
    }
  }
  return notices;
}

/**
 * Which Radar items count as "new" for this run: those first seen in the 24 h before the most recent `hourUtc`
 * o'clock (the cron's hour in vercel.json). Consecutive daily runs cover back-to-back windows, so an item is announced
 * once, and a second run within the same day finds the same window (and the same dedupe key).
 */
export function radarMatchWindow(now: Date, hourUtc = 15): { from: string; to: string; day: string } {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hourUtc));
  if (end.getTime() > now.getTime()) end.setUTCDate(end.getUTCDate() - 1);
  const start = new Date(end.getTime() - 24 * 3_600_000);
  return { from: start.toISOString(), to: end.toISOString(), day: end.toISOString().slice(0, 10) };
}

export type SavedFilterForNotice = { id: string; userId: string; name: string; filter: RadarFilter };

const HREF_MAX = 500;

/** One notice per saved filter per window, summarizing the new items that match it. */
export function radarMatchNotice(saved: SavedFilterForNotice, titles: string[], day: string): NoticeInput | null {
  if (titles.length === 0) return null;
  const count = titles.length;
  const href = radarHref(saved.filter);
  const shown = titles.slice(0, 3).join("; ");
  return {
    userId: saved.userId,
    kind: "radar_match",
    title: count === 1 ? `1 concurso novo para “${saved.name}”` : `${count} concursos novos para “${saved.name}”`,
    body: count > 3 ? `${shown} e mais ${count - 3}.` : `${shown}.`,
    href: href.length <= HREF_MAX ? href : "/radar",
    dedupe: `radar_match:${saved.id}:${day}`,
  };
}

/** "agora", "há 5 min", "há 3 h", "ontem", "há 4 dias", then the date. */
export function relativeTime(iso: string, timezone: string, now = new Date()): string {
  const then = new Date(iso);
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  if (minutes < 24 * 60) return `há ${Math.floor(minutes / 60)} h`;
  const thenDay = todayIn(timezone, then);
  const today = todayIn(timezone, now);
  const days = daysBetween(thenDay, today);
  if (days <= 1) return "ontem";
  if (days < 7) return `há ${days} dias`;
  const sameYear = thenDay.slice(0, 4) === today.slice(0, 4);
  return formatDate(thenDay, sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
}
