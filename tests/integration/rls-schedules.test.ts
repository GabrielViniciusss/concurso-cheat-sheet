import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Schedule tables: everything private, and nothing can hang from another person's rows.

let a: TestUser;
let b: TestUser;
let userExamA: string;
let userExamB: string;
let topicId: string;
let materialA: string;
let materialB: string;
let scheduleA: string;
let sessionA: string;
let sessionA2: string;
let blockA: string;
let scheduleB: string;
let sessionB: string;

async function setup(user: TestUser, title: string) {
  const exam = await user.client.from("exams").insert({ title }).select("id").single();
  if (exam.error) throw exam.error;
  const role = await user.client.from("exam_roles").insert({ exam_id: exam.data.id, name: "Analista" }).select("id").single();
  if (role.error) throw role.error;
  const topic = await user.client.from("edital_topics").insert({ role_id: role.data.id, discipline: "BD", text: "SQL" }).select("id").single();
  if (topic.error) throw topic.error;
  const userExam = await user.client.from("user_exams").insert({ exam_id: exam.data.id, role_id: role.data.id }).select("id").single();
  if (userExam.error) throw userExam.error;
  const material = await user.client.from("materials").insert({ kind: "markdown", title: "SQL", content: "## Um\n\nx" }).select("id").single();
  if (material.error) throw material.error;
  const schedule = await user.client.from("schedules").insert({ user_exam_id: userExam.data.id }).select("id").single();
  if (schedule.error) throw schedule.error;
  const sessions = await user.client
    .from("schedule_sessions")
    .insert([
      { schedule_id: schedule.data.id, date: "2026-12-21", title: "Dia 1" },
      { schedule_id: schedule.data.id, date: "2026-12-22", title: "Dia 2" },
    ])
    .select("id, date");
  if (sessions.error) throw sessions.error;
  const byDate = Object.fromEntries(sessions.data.map((s) => [s.date, s.id]));
  return { userExam: userExam.data.id, topic: topic.data.id, material: material.data.id, schedule: schedule.data.id, session: byDate["2026-12-21"], session2: byDate["2026-12-22"] };
}

beforeAll(async () => {
  a = await createTestUser("sa");
  b = await createTestUser("sb");
  const setA = await setup(a, "Concurso A");
  const setB = await setup(b, "Concurso B");
  ({ userExam: userExamA, topic: topicId, material: materialA, schedule: scheduleA, session: sessionA, session2: sessionA2 } = setA);
  ({ userExam: userExamB, material: materialB, schedule: scheduleB, session: sessionB } = setB);

  const block = await a.client
    .from("schedule_blocks")
    .insert({ session_id: sessionA, discipline: "BD", title: "SQL I", position: 0 })
    .select("id")
    .single();
  if (block.error) throw block.error;
  blockA = block.data.id;
  const reading = await a.client.from("schedule_readings").insert({ block_id: blockA, material_id: materialA, sections: "1" });
  if (reading.error) throw reading.error;
  const topic = await a.client.from("schedule_block_topics").insert({ block_id: blockA, topic_id: topicId });
  if (topic.error) throw topic.error;
});

afterAll(async () => {
  await deleteTestUser(a);
  await deleteTestUser(b);
});

describe("schedules", () => {
  it("are read only by their owner", async () => {
    for (const table of ["schedules", "schedule_sessions", "schedule_blocks", "schedule_readings", "schedule_block_topics"] as const) {
      const own = await a.client.from(table).select("*");
      expect(own.data?.length, table).toBeGreaterThan(0);
      const other = await b.client.from(table).select("*").eq("user_id", a.id);
      expect(other.data, table).toEqual([]);
      const anon = await anonClient().from(table).select("*");
      expect(anon.data ?? [], table).toEqual([]);
    }
  });

  it("allow one active schedule per concurso", async () => {
    const second = await a.client.from("schedules").insert({ user_exam_id: userExamA });
    expect(second.error?.code).toBe("23505");
  });

  it("cannot hang from another person's rows", async () => {
    const schedule = await b.client.from("schedules").insert({ user_exam_id: userExamA });
    expect(schedule.error).not.toBeNull();
    const session = await b.client.from("schedule_sessions").insert({ schedule_id: scheduleA, date: "2027-01-01" });
    expect(session.error).not.toBeNull();
    const block = await b.client.from("schedule_blocks").insert({ session_id: sessionA, discipline: "X", title: "Y" });
    expect(block.error).not.toBeNull();
    const reading = await b.client.from("schedule_readings").insert({ block_id: blockA, material_id: materialB });
    expect(reading.error).not.toBeNull();
    // Own block, someone else's material.
    const foreignMaterial = await a.client.from("schedule_readings").insert({ block_id: blockA, material_id: materialB });
    expect(foreignMaterial.error).not.toBeNull();
    // Own block, a topic the person cannot read.
    const blockB = await b.client.from("schedule_blocks").insert({ session_id: sessionB, discipline: "X", title: "Y" }).select("id").single();
    expect(blockB.error).toBeNull();
    const foreignTopic = await b.client.from("schedule_block_topics").insert({ block_id: blockB.data!.id, topic_id: topicId });
    expect(foreignTopic.error).not.toBeNull();
    // Moving own block into someone else's session.
    await a.client.from("schedule_blocks").update({ session_id: sessionB }).eq("id", blockA);
    const { data } = await adminClient().from("schedule_blocks").select("session_id").eq("id", blockA).single();
    expect(data?.session_id).toBe(sessionA);
  });

  it("cannot be changed or deleted by another person", async () => {
    await b.client.from("schedule_blocks").update({ done_at: new Date().toISOString() }).eq("id", blockA);
    await b.client.from("schedule_sessions").delete().eq("id", sessionA);
    await b.client.from("schedules").delete().eq("id", scheduleA);
    const { data } = await adminClient().from("schedule_blocks").select("done_at").eq("id", blockA).single();
    expect(data?.done_at).toBeNull();
    const sessions = await adminClient().from("schedule_sessions").select("id").eq("schedule_id", scheduleA);
    expect(sessions.data).toHaveLength(2);
  });

  it("applies a reorganization plan in one go, only on the caller's schedule", async () => {
    const other = await b.client.rpc("apply_schedule_plan", {
      p_schedule_id: scheduleA,
      p_plan: { sessions: [{ id: sessionA2, blocks: [blockA] }], delete: [sessionA] },
    });
    expect(other.error).not.toBeNull();

    const foreignBlock = await b.client.rpc("apply_schedule_plan", {
      p_schedule_id: scheduleB,
      p_plan: { sessions: [{ id: sessionB, blocks: [blockA] }], delete: [] },
    });
    expect(foreignBlock.error).not.toBeNull();

    const own = await a.client.rpc("apply_schedule_plan", {
      p_schedule_id: scheduleA,
      p_plan: { sessions: [{ id: sessionA2, title: "Dia 2 (com atraso)", blocks: [blockA] }, { date: "2026-12-23", title: "Novo", kind: "review", blocks: [] }], delete: [sessionA] },
    });
    expect(own.error).toBeNull();
    const block = await a.client.from("schedule_blocks").select("session_id").eq("id", blockA).single();
    expect(block.data?.session_id).toBe(sessionA2);
    const sessions = await a.client.from("schedule_sessions").select("date, title, kind").eq("schedule_id", scheduleA).order("date");
    expect(sessions.data).toEqual([
      { date: "2026-12-22", title: "Dia 2 (com atraso)", kind: "study" },
      { date: "2026-12-23", title: "Novo", kind: "review" },
    ]);
  });

  it("go away with the concurso and with the material", async () => {
    const material = await a.client.from("materials").insert({ kind: "note", title: "Nota", content: "x" }).select("id").single();
    await a.client.from("schedule_readings").insert({ block_id: blockA, material_id: material.data!.id });
    await a.client.from("materials").delete().eq("id", material.data!.id);
    const readings = await a.client.from("schedule_readings").select("material_id").eq("block_id", blockA);
    expect(readings.data?.map((r) => r.material_id)).toEqual([materialA]);

    await b.client.from("user_exams").delete().eq("id", userExamB);
    const left = await adminClient().from("schedules").select("id").eq("id", scheduleB);
    expect(left.data).toEqual([]);
  });
});
