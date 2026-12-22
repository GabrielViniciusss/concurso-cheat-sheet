import { startOfWeek } from "@/lib/dates";
import { parseSectionList } from "@/lib/materials/sections";
import type { ScheduleDaysPayload } from "@/lib/proposals/schemas";
import { fillFromTopics, type FillTopic } from "./fill";

// The AI decides priorities (order, which topics get two blocks, what to leave out, a focus line); code lays the
// plan on the calendar with fillFromTopics, so the days always respect weekdays, days off, 1–3 blocks and revision.

export type AiOrder = {
  /** Topic numbers (1-based, as listed to the AI) in study order. */
  ordem: number[];
  /** Topics that deserve a second block. */
  dobrar: number[];
  /** Topics the person asked to leave out. */
  excluir: number[];
  foco: { topico: number; foco: string }[];
};

export type PlanOptions = {
  days: { date: string; kind: "study" | "rest" }[];
  topics: FillTopic[];
  order: AiOrder;
  blocksPerDay: number;
  reviewDays: number;
  /** One mock exam a week, on the last study day of each week with 3+ study days (not in the revision week). */
  weeklyMock: boolean;
  discursive: boolean;
};

export function orderTopics(topics: FillTopic[], order: AiOrder): { list: FillTopic[]; focus: Map<string, string> } {
  const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= topics.length;
  const excluded = new Set(order.excluir.filter(valid));
  const seen = new Set<number>();
  const sequence: number[] = [];
  for (const n of [...order.ordem, ...topics.map((_, i) => i + 1)]) {
    if (!valid(n) || seen.has(n) || excluded.has(n)) continue;
    seen.add(n);
    sequence.push(n);
  }
  const doubled = new Set(order.dobrar.filter(valid));
  const list: FillTopic[] = [];
  for (const n of sequence) {
    const topic = topics[n - 1];
    list.push(topic);
    if (doubled.has(n)) list.push({ ...topic, text: `${topic.text} (parte 2)` });
  }
  const focus = new Map<string, string>();
  for (const f of order.foco) if (valid(f.topico) && f.foco.trim()) focus.set(topics[f.topico - 1].id, f.foco.trim().slice(0, 1000));
  return { list, focus };
}

export function buildPlanDays(options: PlanOptions): ScheduleDaysPayload["days"] {
  const study = options.days.filter((d) => d.kind === "study").map((d) => d.date);
  const reviewDays = Math.min(Math.max(0, options.reviewDays), Math.max(0, study.length - 1));
  const contentDates = study.slice(0, study.length - reviewDays);

  const mockDates = new Set<string>();
  if (options.weeklyMock) {
    const byWeek = new Map<string, string[]>();
    for (const date of contentDates) byWeek.set(startOfWeek(date), [...(byWeek.get(startOfWeek(date)) ?? []), date]);
    const revisionWeek = study[contentDates.length] ? startOfWeek(study[contentDates.length]) : null;
    for (const [week, dates] of byWeek) {
      // Only full enough weeks get a mock, and none in the week the revision starts.
      if (dates.length >= 3 && week !== revisionWeek) mockDates.add(dates[dates.length - 1]);
    }
  }

  const { list, focus } = orderTopics(options.topics, options.order);
  const filled = fillFromTopics({
    studyDates: study.filter((d) => !mockDates.has(d)),
    topics: list,
    blocksPerDay: options.blocksPerDay,
    reviewDays,
  });
  const byDate = new Map(filled.map((d) => [d.date, d]));

  return options.days.map((day) => {
    if (day.kind === "rest") return { date: day.date, kind: "rest" as const, title: "Folga", blocks: [] };
    if (mockDates.has(day.date)) {
      return {
        date: day.date,
        kind: "mock" as const,
        title: "Simulado",
        blocks: [
          { discipline: "Simulado", title: "Simulado da semana", focus: "Prova completa no formato do edital; depois, revise os erros.", readings: [], topics: [] },
          ...(options.discursive
            ? [{ discipline: "Discursiva", title: "Treino de discursiva", focus: "Um tema no formato do edital, com tempo marcado.", readings: [], topics: [] }]
            : []),
        ],
      };
    }
    const filledDay = byDate.get(day.date);
    if (!filledDay) return { date: day.date, kind: "study" as const, title: "", blocks: [] };
    if (filledDay.kind === "review") {
      return {
        date: day.date,
        kind: "review" as const,
        title: "Revisão",
        blocks: [{ discipline: "Revisão", title: "Revisar resumos e o caderno de erros", focus: "", readings: [], topics: [] }],
      };
    }
    // Within the proposal's limits: a short plan for a long edital packs many topics in a block (the focus still
    // names them all).
    return {
      date: day.date,
      kind: "study" as const,
      title: filledDay.title.slice(0, 200),
      blocks: filledDay.blocks.map((block) => ({
        discipline: block.discipline.slice(0, 120),
        title: block.title.slice(0, 200),
        focus: ((block.topicIds.length === 1 ? focus.get(block.topicIds[0]) : null) ?? block.focus ?? "").slice(0, 1000),
        readings: block.readings
          .slice(0, 5)
          .map((r) => ({ materialId: r.materialId, sections: (r.sections ? (parseSectionList(r.sections) ?? []) : []).slice(0, 50), note: "" })),
        topics: [...new Set(block.topicIds)]
          .map((id) => options.topics.find((t) => t.id === id)?.text.slice(0, 2000) ?? "")
          .filter(Boolean)
          .slice(0, 20),
      })),
    };
  });
}
