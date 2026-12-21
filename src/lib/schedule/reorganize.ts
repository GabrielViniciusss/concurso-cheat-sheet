import { addDays } from "@/lib/dates";
import { MAX_BLOCKS_PER_DAY, sortSessions, type PlanBlock, type PlanSession, type SessionKind } from "./model";
import { nextStudyDay } from "./preferences";

// Redistributes the blocks left behind. Nothing done moves, rest days stay rest days, and the result is
// a plan (applied in one transaction by the SQL function apply_schedule_plan) plus the list of what
// changes, so the person sees it before accepting.
//
// - "push": the late days come first and everything pending slides forward by as many study days as
//   needed. Order and daily mix are kept; the end of the schedule may move later.
// - "fit": each late block goes into the earliest coming day with room (fewer than 3 blocks), preferring
//   a day without that matéria. The end does not move; what does not fit stays where it was.

export type Strategy = "push" | "fit";

export type ApplyPlan = {
  sessions: { id?: string; date?: string; title?: string; kind?: SessionKind; blocks: string[] }[];
  delete: string[];
};

export type BlockMove = { blockId: string; discipline: string; title: string; from: string; to: string };

export type Reorganization = {
  plan: ApplyPlan;
  moves: BlockMove[];
  unplaced: PlanBlock[];
  lateCount: number;
  endBefore: string | null;
  endAfter: string | null;
};

function lastWorkDate(days: { date: string; kind: SessionKind; blocks: unknown[] }[]): string | null {
  const work = days.filter((day) => day.kind !== "rest" && day.blocks.length > 0);
  return work.length ? work[work.length - 1].date : null;
}

export function reorganize(
  input: PlanSession[],
  today: string,
  strategy: Strategy,
  options: { weekdays: number[]; daysOff: string[]; maxBlocksPerDay?: number } = { weekdays: [], daysOff: [] },
): Reorganization {
  const sessions = sortSessions(input);
  const late = sessions.filter((session) => session.date < today && session.kind !== "rest" && session.blocks.some((block) => !block.done));
  const lateCount = late.reduce((sum, session) => sum + session.blocks.filter((block) => !block.done).length, 0);
  const endBefore = lastWorkDate(sessions);
  const empty: Reorganization = { plan: { sessions: [], delete: [] }, moves: [], unplaced: [], lateCount, endBefore, endAfter: endBefore };
  if (lateCount === 0) return empty;

  const dateOf = new Map<string, string>();
  for (const session of sessions) for (const block of session.blocks) dateOf.set(block.id, session.date);

  // Final contents of every touched day, keyed by session id (or "new:<date>").
  const result = new Map<string, { id?: string; date: string; title: string; kind: SessionKind; blocks: PlanBlock[] }>();
  const unplaced: PlanBlock[] = [];

  if (strategy === "push") {
    const slots = sessions.filter((session) => session.date >= today && session.kind !== "rest" && !session.blocks.some((block) => block.done));
    const groups = [
      ...late.map((session) => ({ title: session.title, kind: session.kind, blocks: session.blocks.filter((block) => !block.done) })),
      ...slots.map((session) => ({ title: session.title, kind: session.kind, blocks: session.blocks })),
    ];
    // New days open after the current end, and never before today.
    const dayBeforeToday = addDays(today, -1);
    let lastDate = sessions[sessions.length - 1].date;
    if (lastDate < dayBeforeToday) lastDate = dayBeforeToday;
    groups.forEach((group, i) => {
      const slot = slots[i];
      if (slot) {
        result.set(slot.id, { id: slot.id, date: slot.date, title: group.title, kind: group.kind, blocks: group.blocks });
      } else {
        lastDate = nextStudyDay(lastDate, options.weekdays, options.daysOff);
        result.set(`new:${lastDate}`, { date: lastDate, title: group.title, kind: group.kind, blocks: group.blocks });
      }
    });
  } else {
    const max = options.maxBlocksPerDay ?? MAX_BLOCKS_PER_DAY;
    const slots = sessions
      .filter((session) => session.date >= today && (session.kind === "study" || session.kind === "review"))
      .map((session) => ({ id: session.id, date: session.date, title: session.title, kind: session.kind, blocks: [...session.blocks], added: false }));
    for (const { blocks } of late) {
      for (const block of blocks.filter((item) => !item.done)) {
        const target =
          slots.find((slot) => slot.blocks.length < max && !slot.blocks.some((other) => other.discipline === block.discipline)) ??
          slots.find((slot) => slot.blocks.length < max);
        if (!target) {
          unplaced.push(block);
          continue;
        }
        target.blocks.push(block);
        target.added = true;
      }
    }
    for (const slot of slots.filter((item) => item.added)) {
      result.set(slot.id, { id: slot.id, date: slot.date, title: slot.title, kind: slot.kind, blocks: slot.blocks });
    }
  }

  const placed = new Set([...result.values()].flatMap((day) => day.blocks.map((block) => block.id)));
  const deleted = late
    .filter((session) => session.blocks.every((block) => block.done || placed.has(block.id)) && !session.blocks.some((block) => block.done))
    .map((session) => session.id);

  const moves: BlockMove[] = [];
  for (const day of result.values()) {
    for (const block of day.blocks) {
      const from = dateOf.get(block.id)!;
      if (from !== day.date) moves.push({ blockId: block.id, discipline: block.discipline, title: block.title, from, to: day.date });
    }
  }
  moves.sort((a, b) => a.to.localeCompare(b.to) || a.from.localeCompare(b.from));

  // End after: replay the plan over the current days.
  const after = new Map(sessions.map((session) => [session.id as string, { date: session.date, kind: session.kind, blocks: session.blocks.filter((block) => !placed.has(block.id)) as unknown[] }]));
  for (const id of deleted) after.delete(id);
  for (const [key, day] of result) after.set(key, { date: day.date, kind: day.kind, blocks: day.blocks });

  return {
    plan: {
      sessions: [...result.values()].map((day) =>
        day.id
          ? { id: day.id, title: day.title, kind: day.kind, blocks: day.blocks.map((block) => block.id) }
          : { date: day.date, title: day.title, kind: day.kind, blocks: day.blocks.map((block) => block.id) },
      ),
      delete: deleted,
    },
    moves,
    unplaced,
    lateCount,
    endBefore,
    endAfter: lastWorkDate(sortSessions([...after.values()])),
  };
}

