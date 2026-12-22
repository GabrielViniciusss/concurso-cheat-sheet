import { describe, expect, it } from "vitest";
import { skeletonDays } from "./preferences";
import { buildPlanDays, orderTopics, type AiOrder } from "./ai-plan";
import type { FillTopic } from "./fill";
import { PROPOSAL_KINDS } from "@/lib/proposals/schemas";

const topics: FillTopic[] = [
  { id: "t1", discipline: "Português", text: "Crase", materials: [{ id: "m1", sections: "1-2" }] },
  { id: "t2", discipline: "Português", text: "Regência", materials: [] },
  { id: "t3", discipline: "Informática", text: "Redes", materials: [] },
  { id: "t4", discipline: "Direito", text: "Constituição", materials: [] },
];
const order = (o: Partial<AiOrder>): AiOrder => ({ ordem: [], dobrar: [], excluir: [], foco: [], ...o });

describe("AI plan laid on the calendar", () => {
  it("follows the AI order, doubles, leaves out and keeps unlisted topics at the end", () => {
    const { list, focus } = orderTopics(topics, order({ ordem: [3, 1, 99], dobrar: [3], excluir: [4], foco: [{ topico: 1, foco: "Casos proibidos" }] }));
    expect(list.map((t) => t.text)).toEqual(["Redes", "Redes (parte 2)", "Crase", "Regência"]);
    expect(focus.get("t1")).toBe("Casos proibidos");
  });

  it("builds valid days: rest kept, weekly mock, revision at the end, readings with sections", () => {
    // Mon 2027-01-04 to Sun 2027-01-24, studying Mon–Sat.
    const days = skeletonDays({ start: "2027-01-04", end: "2027-01-24", weekdays: [1, 2, 3, 4, 5, 6], daysOff: [] });
    const plan = buildPlanDays({ days, topics, order: order({ ordem: [1, 2, 3, 4] }), blocksPerDay: 2, reviewDays: 3, weeklyMock: true, discursive: false });
    expect(plan).toHaveLength(21);
    expect(plan.filter((d) => d.kind === "rest").map((d) => d.date)).toEqual(["2027-01-10", "2027-01-17", "2027-01-24"]);
    expect(plan.filter((d) => d.kind === "mock").map((d) => d.date)).toEqual(["2027-01-09", "2027-01-16"]);
    expect(plan.slice(-4, -1).every((d) => d.kind === "review")).toBe(true);
    const first = plan[0];
    expect(first.blocks.length).toBeLessThanOrEqual(2);
    expect(first.blocks[0]).toMatchObject({ discipline: "Português", title: "Crase", readings: [{ materialId: "m1", sections: [1, 2] }], topics: ["Crase"] });
    expect(new Set(first.blocks.map((b) => b.discipline)).size).toBe(first.blocks.length);
  });

  it("stays within the proposal limits when a long edital meets a short plan", () => {
    const many: FillTopic[] = Array.from({ length: 300 }, (_, i) => ({
      id: `t${i}`,
      discipline: ["Português", "Direito", "Informática"][i % 3],
      text: `Tópico ${i} ${"x".repeat(50)}`,
      materials: Array.from({ length: (i % 2) + 1 }, () => ({ id: crypto.randomUUID(), sections: "1-60" })),
    }));
    const days = skeletonDays({ start: "2027-01-04", end: "2027-01-17", weekdays: [1, 2, 3, 4, 5, 6], daysOff: [] });
    const plan = buildPlanDays({ days, topics: many, order: order({}), blocksPerDay: 2, reviewDays: 2, weeklyMock: true, discursive: true });
    const parsed = PROPOSAL_KINDS.schedule_days.payload.safeParse({ note: "", days: plan });
    expect(parsed.success ? "ok" : parsed.error.issues[0]).toBe("ok");
  });
});
