import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MaterialKind } from "@/lib/materials/queries";
import { sortSessions, type PlanSession, type SessionKind } from "./model";
import { readPreferences } from "./preferences";

export type Reading = {
  id: string;
  sections: string | null;
  note: string | null;
  material: { id: string; title: string; kind: MaterialKind };
};

export type Block = {
  id: string;
  discipline: string;
  title: string;
  focus: string | null;
  position: number;
  done: boolean;
  /** "Resolver N questões": a question list to solve in this block. */
  list: { id: string; name: string; count: number } | null;
  readings: Reading[];
  topics: { id: string; text: string }[];
};

export type Session = { id: string; date: string; title: string; kind: SessionKind; blocks: Block[] };
export type Schedule = { id: string; sessions: Session[] };

const SCHEDULE_SELECT = `
  id,
  sessions:schedule_sessions (
    id, date, title, kind,
    blocks:schedule_blocks (
      id, discipline, title, focus, position, done_at, created_at,
      list:question_lists ( id, name, items:question_list_items ( count ) ),
      readings:schedule_readings ( id, sections, note, position, material:materials ( id, title, kind ) ),
      topics:schedule_block_topics ( topic:edital_topics ( id, text ) )
    )
  )
`;

type Row = {
  id: string;
  sessions: {
    id: string;
    date: string;
    title: string;
    kind: SessionKind;
    blocks: {
      id: string;
      discipline: string;
      title: string;
      focus: string | null;
      position: number;
      done_at: string | null;
      created_at: string;
      list: { id: string; name: string; items: { count: number }[] } | null;
      readings: { id: string; sections: string | null; note: string | null; position: number; material: Reading["material"] | null }[];
      topics: { topic: { id: string; text: string } | null }[];
    }[];
  }[];
};

function toSchedule(row: Row): Schedule {
  return {
    id: row.id,
    sessions: sortSessions(
      row.sessions.map((session) => ({
        id: session.id,
        date: session.date,
        title: session.title,
        kind: session.kind,
        blocks: [...session.blocks]
          .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
          .map((block) => ({
            id: block.id,
            discipline: block.discipline,
            title: block.title,
            focus: block.focus,
            position: block.position,
            done: block.done_at !== null,
            list: block.list ? { id: block.list.id, name: block.list.name, count: block.list.items?.[0]?.count ?? 0 } : null,
            readings: [...block.readings]
              .sort((a, b) => a.position - b.position)
              .filter((reading) => reading.material)
              .map((reading) => ({ id: reading.id, sections: reading.sections, note: reading.note, material: reading.material! })),
            topics: block.topics.flatMap((link) => (link.topic ? [link.topic] : [])),
          })),
      })),
    ),
  };
}

// The active schedule of one of my concursos, with everything the "Hoje" screen and the editor show.
export async function getSchedule(userExamId: string): Promise<Schedule | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("schedules")
    .select(SCHEDULE_SELECT)
    .eq("user_exam_id", userExamId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw error;
  return data ? toSchedule(data as unknown as Row) : null;
}

export function toPlan(sessions: Session[]): PlanSession[] {
  return sessions.map((session) => ({
    id: session.id,
    date: session.date,
    title: session.title,
    kind: session.kind,
    blocks: session.blocks.map((block) => ({ id: block.id, discipline: block.discipline, title: block.title, done: block.done })),
  }));
}

// A reading opened from the "Hoje" screen: which block and day it belongs to.
export async function getReading(readingId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("schedule_readings")
    .select("id, sections, note, material_id, block:schedule_blocks ( id, title, discipline, session:schedule_sessions ( date, schedule:schedules ( user_exam_id ) ) )")
    .eq("id", readingId)
    .maybeSingle();
  if (!data?.block?.session?.schedule) return null;
  return {
    id: data.id,
    sections: data.sections,
    note: data.note,
    materialId: data.material_id,
    blockTitle: data.block.title,
    date: data.block.session.date,
    userExamId: data.block.session.schedule.user_exam_id,
  };
}

export async function getPreferences(userExamId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("user_exams").select("preferences").eq("id", userExamId).maybeSingle();
  return readPreferences(data?.preferences);
}

export type TodaySummary = {
  session: { title: string; kind: SessionKind; done: number; total: number } | null;
  late: number;
};

// For the home page: today's session and late blocks of each concurso that has a schedule.
export async function getTodaySummaries(today: string): Promise<Map<string, TodaySummary>> {
  const supabase = await createClient();
  const [schedules, sessions, late] = await Promise.all([
    supabase.from("schedules").select("id, user_exam_id").eq("status", "active"),
    supabase.from("schedule_sessions").select("schedule_id, title, kind, blocks:schedule_blocks ( done_at )").eq("date", today),
    supabase
      .from("schedule_blocks")
      .select("id, session:schedule_sessions!inner ( schedule_id, date, kind )")
      .is("done_at", null)
      .lt("session.date", today)
      .neq("session.kind", "rest"),
  ]);
  const summaries = new Map<string, TodaySummary>();
  const examOf = new Map((schedules.data ?? []).map((row) => [row.id, row.user_exam_id]));
  for (const userExamId of examOf.values()) summaries.set(userExamId, { session: null, late: 0 });
  for (const row of sessions.data ?? []) {
    const summary = summaries.get(examOf.get(row.schedule_id) ?? "");
    if (summary) {
      summary.session = { title: row.title, kind: row.kind, done: row.blocks.filter((block) => block.done_at).length, total: row.blocks.length };
    }
  }
  for (const row of late.data ?? []) {
    const summary = summaries.get(examOf.get(row.session.schedule_id) ?? "");
    if (summary) summary.late++;
  }
  return summaries;
}
