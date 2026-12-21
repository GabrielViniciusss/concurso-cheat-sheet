import { z } from "zod";
import { addDays, daysBetween, isIsoDate, weekdayOf } from "@/lib/dates";
import { MAX_SCHEDULE_DAYS } from "./model";

// Study preferences live in user_exams.preferences (jsonb). Stage 5's AI conversation fills the same
// fields, so keep this the only reader and writer of that object.

export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;
export const WEEKDAYS_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] as const;

const isoDate = z.string().refine(isIsoDate, "Data inválida.");

export const preferencesSchema = z.object({
  weekdays: z.array(z.number().int().min(0).max(6)).max(7),
  daysOff: z.array(isoDate).max(200),
  notes: z.string().max(2000),
});

export type Preferences = z.infer<typeof preferencesSchema>;

export const DEFAULT_PREFERENCES: Preferences = { weekdays: [1, 2, 3, 4, 5, 6], daysOff: [], notes: "" };

export function readPreferences(raw: unknown): Preferences {
  const value = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const merged = { ...DEFAULT_PREFERENCES };
  for (const key of Object.keys(DEFAULT_PREFERENCES) as (keyof Preferences)[]) {
    const field = preferencesSchema.shape[key].safeParse(value[key]);
    if (field.success) (merged as Record<string, unknown>)[key] = field.data;
  }
  return merged;
}

// "25/12, 2026-12-31, 1/1/2027" → ISO dates. Day/month without a year takes the next one on or after `from`.
export function parseDaysOff(text: string, from: string): { dates: string[]; invalid: string[] } {
  const dates = new Set<string>();
  const invalid: string[] = [];
  for (const part of text.split(/[\s,;]+/).filter(Boolean)) {
    let iso: string | null = null;
    const br = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(part);
    if (isIsoDate(part)) iso = part;
    else if (br) {
      const day = br[1].padStart(2, "0");
      const month = br[2].padStart(2, "0");
      if (br[3]) {
        const year = br[3].length === 2 ? `20${br[3]}` : br[3];
        iso = `${year}-${month}-${day}`;
      } else {
        const year = Number(from.slice(0, 4));
        iso = `${year}-${month}-${day}`;
        if (isIsoDate(iso) && iso < from) iso = `${year + 1}-${month}-${day}`;
      }
    }
    if (iso && isIsoDate(iso)) dates.add(iso);
    else invalid.push(part);
  }
  return { dates: [...dates].sort(), invalid };
}

export function formatDaysOff(dates: string[]): string {
  return dates.map((date) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`).join(", ");
}

// The days between start and end: study days on the chosen weekdays, rest on the others and on days off.
export function skeletonDays(options: { start: string; end: string; weekdays: number[]; daysOff: string[] }) {
  const { start, end, weekdays, daysOff } = options;
  const total = daysBetween(start, end) + 1;
  if (total < 1 || total > MAX_SCHEDULE_DAYS) return [];
  const off = new Set(daysOff);
  return Array.from({ length: total }, (_, i) => {
    const date = addDays(start, i);
    const study = weekdays.includes(weekdayOf(date)) && !off.has(date);
    return { date, kind: study ? ("study" as const) : ("rest" as const) };
  });
}

// Next study day strictly after `after`, used when a reorganization needs more days.
export function nextStudyDay(after: string, weekdays: number[], daysOff: string[]): string {
  const off = new Set(daysOff);
  const days = weekdays.length ? weekdays : [0, 1, 2, 3, 4, 5, 6];
  let date = addDays(after, 1);
  for (let i = 0; i < 400 && (!days.includes(weekdayOf(date)) || off.has(date)); i++) date = addDays(date, 1);
  return date;
}
