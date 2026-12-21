import { describe, expect, it } from "vitest";
import { fillFromTopics, type FillTopic } from "./fill";
import { isComplete, lateBlocks, pickDay, progress, weekAround, type PlanSession } from "./model";
import { nextStudyDay, parseDaysOff, readPreferences, skeletonDays } from "./preferences";
import { reorganize } from "./reorganize";
import { sectionShare } from "@/lib/materials/sections";

let seq = 0;
function block(discipline: string, title: string, done = false) {
  return { id: `b${++seq}-${title}`, discipline, title, done };
}
function session(date: string, blocks: PlanSession["blocks"], kind: PlanSession["kind"] = "study", title = ""): PlanSession {
  return { id: `s-${date}`, date, title: title || blocks.map((b) => b.title).join(" · "), kind, blocks };
}

describe("preferences", () => {
  it("falls back field by field to the defaults", () => {
    expect(readPreferences(null).weekdays).toEqual([1, 2, 3, 4, 5, 6]);
    const prefs = readPreferences({ weekdays: [1, 3], daysOff: "x" });
    expect(prefs).toEqual({ weekdays: [1, 3], daysOff: [], notes: "" });
  });

  it("reads days off typed in Brazilian format", () => {
    const { dates, invalid } = parseDaysOff("25/12, 1/1 2027-02-16; 31/02 amanhã", "2026-12-21");
    expect(dates).toEqual(["2026-12-25", "2027-01-01", "2027-02-16"]);
    expect(invalid).toEqual(["31/02", "amanhã"]);
  });

  it("builds the skeleton with study weekdays and rest on the rest", () => {
    // 2026-12-21 is a Monday.
    const days = skeletonDays({ start: "2026-12-21", end: "2026-12-27", weekdays: [1, 2, 3, 4, 5], daysOff: ["2026-12-25"] });
    expect(days.map((d) => d.kind)).toEqual(["study", "study", "study", "study", "rest", "rest", "rest"]);
    expect(skeletonDays({ start: "2026-12-21", end: "2026-12-20", weekdays: [1], daysOff: [] })).toEqual([]);
    expect(skeletonDays({ start: "2026-01-01", end: "2027-06-01", weekdays: [1], daysOff: [] })).toEqual([]);
  });

  it("finds the next study day skipping days off", () => {
    expect(nextStudyDay("2026-12-24", [1, 2, 3, 4, 5], ["2026-12-25"])).toBe("2026-12-28");
    expect(nextStudyDay("2026-12-24", [], [])).toBe("2026-12-25");
  });
});

describe("fill from the edital", () => {
  const topics: FillTopic[] = [
    { id: "p1", discipline: "Português", text: "Crase", materials: [{ id: "m1", sections: "1" }] },
    { id: "p2", discipline: "Português", text: "Regência", materials: [{ id: "m1", sections: "3-4" }] },
    { id: "b1", discipline: "Banco de dados", text: "SQL", materials: [] },
    { id: "b2", discipline: "Banco de dados", text: "Normalização", materials: [] },
    { id: "d1", discipline: "Direito", text: "Lei 8.112", materials: [{ id: "m2", sections: null }] },
  ];

  it("alternates matérias and keeps the edital order", () => {
    const days = fillFromTopics({ studyDates: ["d1", "d2", "d3", "d4"], topics, blocksPerDay: 2, reviewDays: 1 });
    expect(days.map((d) => d.kind)).toEqual(["study", "study", "study", "review"]);
    expect(days[0].blocks.map((b) => b.title)).toEqual(["Crase", "SQL"]);
    expect(days[1].blocks.map((b) => b.title)).toEqual(["Lei 8.112", "Regência"]);
    expect(days[2].blocks.map((b) => b.title)).toEqual(["Normalização"]);
    expect(days[0].title).toBe("Português · Banco de dados");
    for (const day of days) expect(new Set(day.blocks.map((b) => b.discipline)).size).toBe(day.blocks.length);
  });

  it("turns linked materials into readings with their sections", () => {
    const [first] = fillFromTopics({ studyDates: ["d1"], topics: topics.slice(0, 1), blocksPerDay: 1, reviewDays: 0 });
    expect(first.blocks[0].readings).toEqual([{ materialId: "m1", sections: "1" }]);
  });

  it("groups topics when there are more topics than room", () => {
    const days = fillFromTopics({ studyDates: ["d1", "d2", "d3"], topics, blocksPerDay: 1, reviewDays: 0 });
    const all = days.flatMap((d) => d.blocks.flatMap((b) => b.topicIds));
    expect(new Set(all).size).toBe(topics.length);
    const portuguese = days.flatMap((d) => d.blocks).find((b) => b.discipline === "Português")!;
    expect(portuguese.topicIds).toEqual(["p1", "p2"]);
    expect(portuguese.title).toBe("Crase e mais 1");
    expect(portuguese.readings).toEqual([{ materialId: "m1", sections: "1, 3, 4" }]);
  });

  it("leaves days empty when topics run out and never uses all days for review", () => {
    const days = fillFromTopics({ studyDates: ["d1", "d2", "d3"], topics: topics.slice(0, 1), blocksPerDay: 3, reviewDays: 9 });
    expect(days.map((d) => d.kind)).toEqual(["study", "review", "review"]);
    expect(days[0].blocks).toHaveLength(1);
  });
});

describe("Hoje", () => {
  const sessions = [
    session("2026-12-21", [block("A", "a1", true), block("B", "b1", true)]),
    session("2026-12-22", [block("A", "a2", true), block("B", "b2")]),
    session("2026-12-23", [], "rest", "Folga"),
    session("2026-12-24", [block("C", "c1")]),
  ];

  it("shows today's session with its neighbours", () => {
    expect(pickDay(sessions, "2026-12-22")).toMatchObject({ state: "today", previous: "2026-12-21", next: "2026-12-23" });
  });

  it("shows a chosen day, the next one when today has none, and the start or the end", () => {
    expect(pickDay(sessions, "2026-12-22", "2026-12-24")).toMatchObject({ state: "chosen", next: null });
    expect(pickDay(sessions, "2026-12-22", "2030-01-01")?.state).toBe("today");
    expect(pickDay(sessions.filter((s) => s.date !== "2026-12-23"), "2026-12-23")).toMatchObject({ state: "no-session-today", session: { date: "2026-12-24" } });
    expect(pickDay(sessions, "2026-12-18")).toMatchObject({ state: "before-start", daysToStart: 3, session: { date: "2026-12-21" } });
    expect(pickDay(sessions, "2026-12-30")).toMatchObject({ state: "after-end", session: { date: "2026-12-24" } });
    expect(pickDay([], "2026-12-30")).toBeNull();
  });

  it("counts progress, complete days and late blocks", () => {
    expect(progress(sessions)).toEqual({ blocksDone: 3, blocksTotal: 5, sessionsDone: 1, sessionsTotal: 3 });
    expect(isComplete(sessions[2])).toBe(false);
    expect(lateBlocks(sessions, "2026-12-24").map((l) => l.block.title)).toEqual(["b2"]);
    expect(lateBlocks(sessions, "2026-12-22")).toEqual([]);
  });

  it("lays the week from Monday to Sunday", () => {
    const week = weekAround(sessions, "2026-12-24");
    expect(week.map((d) => d.date)).toEqual(["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
    expect(week[4].session).toBeNull();
  });
});

describe("reorganize", () => {
  // Mon 21 (late, 1 done), Tue 22 (late), Wed 23 rest, Thu 24 = today, Fri 25, Sat 26.
  function plan() {
    return [
      session("2026-12-21", [block("A", "a1", true), block("B", "b1")]),
      session("2026-12-22", [block("C", "c1"), block("A", "a2")]),
      session("2026-12-23", [], "rest", "Folga"),
      session("2026-12-24", [block("B", "b2")]),
      session("2026-12-25", [block("C", "c2"), block("A", "a3", true)]),
      session("2026-12-26", [block("A", "a4")]),
    ];
  }
  const today = "2026-12-24";
  const prefs = { weekdays: [1, 2, 3, 4, 5, 6], daysOff: [] };

  function titlesByDate(sessions: PlanSession[], result: ReturnType<typeof reorganize>) {
    const byId = new Map(sessions.flatMap((s) => s.blocks.map((b) => [b.id, b.title] as const)));
    const out: Record<string, string[]> = {};
    for (const day of result.plan.sessions) {
      const date = day.date ?? sessions.find((s) => s.id === day.id)!.date;
      out[date] = day.blocks.map((id) => byId.get(id)!);
    }
    return out;
  }

  it("does nothing when nothing is late", () => {
    const result = reorganize(plan(), "2026-12-21", "push", prefs);
    expect(result.lateCount).toBe(0);
    expect(result.plan).toEqual({ sessions: [], delete: [] });
  });

  it("push: late days come first, the rest slides, done blocks and rest days stay", () => {
    const sessions = plan();
    const result = reorganize(sessions, today, "push", prefs);
    expect(result.lateCount).toBe(3);
    expect(titlesByDate(sessions, result)).toEqual({
      "2026-12-24": ["b1"],
      "2026-12-26": ["c1", "a2"],
      "2026-12-28": ["b2"],
      "2026-12-29": ["a4"],
    });
    // Fri 25 has a done block: fixed. Tue 22 is emptied and deleted; Mon 21 keeps its done block.
    expect(result.plan.delete).toEqual(["s-2026-12-22"]);
    expect(result.plan.sessions.find((s) => !s.id)).toBeDefined();
    expect(result.endBefore).toBe("2026-12-26");
    expect(result.endAfter).toBe("2026-12-29");
    expect(result.moves.find((m) => m.title === "a3")).toBeUndefined();
    expect(result.unplaced).toEqual([]);
  });

  it("push: new days skip days off", () => {
    const result = reorganize(plan(), today, "push", { weekdays: [1, 2, 3, 4, 5, 6], daysOff: ["2026-12-28"] });
    expect(result.endAfter).toBe("2026-12-30");
  });

  it("fit: late blocks fill days with room, avoiding the same matéria, and the end stays", () => {
    const sessions = plan();
    const result = reorganize(sessions, today, "fit", prefs);
    expect(titlesByDate(sessions, result)).toEqual({
      "2026-12-24": ["b2", "c1", "a2"],
      "2026-12-25": ["c2", "a3", "b1"],
    });
    expect(result.endAfter).toBe(result.endBefore);
    expect(result.plan.delete).toEqual(["s-2026-12-22"]);
    expect(result.moves.map((m) => `${m.title}:${m.from}>${m.to}`)).toEqual([
      "c1:2026-12-22>2026-12-24",
      "a2:2026-12-22>2026-12-24",
      "b1:2026-12-21>2026-12-25",
    ]);
  });

  it("fit: what does not fit stays where it was", () => {
    const sessions = plan();
    const result = reorganize(sessions, today, "fit", { ...prefs, maxBlocksPerDay: 1 });
    expect(result.moves).toEqual([]);
    expect(result.unplaced.map((b) => b.title)).toEqual(["b1", "c1", "a2"]);
    expect(result.plan.delete).toEqual([]);
  });

  it("push: a schedule that already ended continues from today", () => {
    const sessions = [session("2026-12-21", [block("A", "x1")]), session("2026-12-22", [block("B", "x2")])];
    const result = reorganize(sessions, "2026-12-26", "push", prefs);
    expect(titlesByDate(sessions, result)).toEqual({ "2026-12-26": ["x1"], "2026-12-28": ["x2"] });
    expect(result.plan.delete).toEqual(["s-2026-12-21", "s-2026-12-22"]);
  });
});

describe("section share", () => {
  const markdown = "# Título\n\n## Um\n\naaaa\n\n## Dois\n\nbbbb\n\n## Três\n\ncccc\n";
  it("measures the share of the chosen sections", () => {
    const { share, found } = sectionShare(markdown, [1, 3, 9]);
    expect(found).toEqual([1, 3]);
    expect(share).toBeGreaterThan(0.5);
    expect(share).toBeLessThan(0.8);
    expect(sectionShare("sem títulos", [1])).toEqual({ share: 0, found: [] });
  });
});

describe("schedule forms", async () => {
  const { newScheduleSchema, blockFormSchema } = await import("./schemas");
  const base = { start: "2026-12-21", end: "2027-01-20", fill: "empty", blocksPerDay: "2", reviewDays: "0", weekdays: ["1", "3"] };

  it("accept a schedule with the defaults", () => {
    const parsed = newScheduleSchema.safeParse(base);
    expect(parsed.success).toBe(true);
    expect(parsed.data).toMatchObject({ weekdays: [1, 3], notes: "", daysOff: "" });
  });

  it("reject reversed or too long periods and no study day", () => {
    expect(newScheduleSchema.safeParse({ ...base, end: "2026-12-20" }).success).toBe(false);
    expect(newScheduleSchema.safeParse({ ...base, end: "2028-01-01" }).success).toBe(false);
    expect(newScheduleSchema.safeParse({ ...base, weekdays: [] }).success).toBe(false);
  });

  it("validate the readings of a block", () => {
    const block = { discipline: "BD", title: "SQL", focus: "", topicIds: [] };
    const ok = blockFormSchema.safeParse({ ...block, readings: JSON.stringify([{ materialId: "7d8c0b7e-6a59-4f0e-9a43-2a8d5d0f1c11", sections: "1, 3-5", note: "" }]) });
    expect(ok.success).toBe(true);
    expect(blockFormSchema.safeParse({ ...block, readings: JSON.stringify([{ materialId: "", sections: "", note: "" }]) }).success).toBe(false);
    expect(blockFormSchema.safeParse({ ...block, readings: JSON.stringify([{ materialId: "7d8c0b7e-6a59-4f0e-9a43-2a8d5d0f1c11", sections: "5-3", note: "" }]) }).success).toBe(false);
    expect(blockFormSchema.safeParse({ ...block, readings: "{" }).success).toBe(false);
  });
});
