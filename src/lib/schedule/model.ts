import { addDays, daysBetween, startOfWeek } from "@/lib/dates";

// Pure schedule logic shared by the "Hoje" screen, the editor and (from stage 5) the AI proposals.
// Dates are ISO calendar days ("2026-12-21") in the user's time zone.

export type SessionKind = "study" | "mock" | "review" | "rest";

export const SESSION_KINDS: Record<SessionKind, string> = {
  study: "Estudo",
  mock: "Simulado",
  review: "Revisão",
  rest: "Folga",
};

export const MAX_BLOCKS_PER_DAY = 3;
export const MAX_SCHEDULE_DAYS = 366;

export type PlanBlock = { id: string; discipline: string; title: string; done: boolean };
export type PlanSession = { id: string; date: string; title: string; kind: SessionKind; blocks: PlanBlock[] };

export function sortSessions<T extends { date: string }>(sessions: T[]): T[] {
  return [...sessions].sort((a, b) => a.date.localeCompare(b.date));
}

// A day counts as complete when it had something to do and all of it is done.
export function isComplete(session: Pick<PlanSession, "kind" | "blocks">): boolean {
  return session.kind !== "rest" && session.blocks.length > 0 && session.blocks.every((block) => block.done);
}

export function progress(sessions: Pick<PlanSession, "kind" | "blocks">[]) {
  const work = sessions.filter((session) => session.kind !== "rest" && session.blocks.length > 0);
  const blocks = work.flatMap((session) => session.blocks);
  return {
    blocksDone: blocks.filter((block) => block.done).length,
    blocksTotal: blocks.length,
    sessionsDone: work.filter(isComplete).length,
    sessionsTotal: work.length,
  };
}

// Pending blocks of days that already passed.
export function lateBlocks<T extends PlanSession>(sessions: T[], today: string): { session: T; block: T["blocks"][number] }[] {
  return sortSessions(sessions)
    .filter((session) => session.date < today && session.kind !== "rest")
    .flatMap((session) => session.blocks.filter((block) => !block.done).map((block) => ({ session, block })));
}

export type DayState = "today" | "chosen" | "no-session-today" | "before-start" | "after-end";

// Which session the "Hoje" screen shows, and the neighbours for the previous/next buttons.
export function pickDay<T extends { date: string }>(sessions: T[], today: string, requested?: string | null) {
  const sorted = sortSessions(sessions);
  if (sorted.length === 0) return null;
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  let index = requested ? sorted.findIndex((session) => session.date === requested) : -1;
  let state: DayState = "chosen";
  if (index === -1) {
    index = sorted.findIndex((session) => session.date === today);
    state = "today";
    if (index === -1) {
      if (today < first.date) {
        index = 0;
        state = "before-start";
      } else if (today > last.date) {
        index = sorted.length - 1;
        state = "after-end";
      } else {
        index = sorted.findIndex((session) => session.date > today);
        state = "no-session-today";
      }
    }
  } else if (sorted[index].date === today) {
    state = "today";
  }

  return {
    session: sorted[index],
    state,
    previous: sorted[index - 1]?.date ?? null,
    next: sorted[index + 1]?.date ?? null,
    daysToStart: today < first.date ? daysBetween(today, first.date) : 0,
  };
}

// Monday to Sunday around `date`, with the session of each day (if any).
export function weekAround<T extends { date: string }>(sessions: T[], date: string) {
  const byDate = new Map(sessions.map((session) => [session.date, session]));
  const monday = startOfWeek(date);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i);
    return { date: day, session: byDate.get(day) ?? null };
  });
}
