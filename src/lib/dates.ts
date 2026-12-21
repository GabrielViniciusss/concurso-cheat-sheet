// Dates without time ("2026-12-21") are calendar days in the user's time zone.
// Callers on the server must `await io()` (or createClient()) before using these.

export function todayIn(timezone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function dayNumber(isoDate: string): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

export function daysBetween(fromIsoDate: string, toIsoDate: string): number {
  return Math.round(dayNumber(toIsoDate) - dayNumber(fromIsoDate));
}

export function formatDate(isoDate: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { ...options, timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function countdownLabel(days: number): string {
  if (days === 0) return "é hoje";
  if (days === 1) return "falta 1 dia";
  if (days > 1) return `faltam ${days} dias`;
  if (days === -1) return "foi ontem";
  return `foi há ${-days} dias`;
}

export function formatDateTime(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: timezone }).format(new Date(iso));
}

export function addDays(isoDate: string, days: number): string {
  return new Date((dayNumber(isoDate) + days) * 86_400_000).toISOString().slice(0, 10);
}

// 0 = Sunday … 6 = Saturday, like Date.getUTCDay().
export function weekdayOf(isoDate: string): number {
  return new Date(dayNumber(isoDate) * 86_400_000).getUTCDay();
}

// Weeks start on Monday.
export function startOfWeek(isoDate: string): string {
  return addDays(isoDate, -((weekdayOf(isoDate) + 6) % 7));
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
