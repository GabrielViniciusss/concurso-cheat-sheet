import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// AI tables: usage is written only by the server, proposals and jobs are private.

let a: TestUser;
let b: TestUser;
let userExamA: string;

beforeAll(async () => {
  a = await createTestUser("ai-a");
  b = await createTestUser("ai-b");
  const exam = await a.client.from("exams").insert({ title: "IA" }).select("id").single();
  if (exam.error) throw exam.error;
  const role = await a.client.from("exam_roles").insert({ exam_id: exam.data.id, name: "Analista" }).select("id").single();
  if (role.error) throw role.error;
  const userExam = await a.client.from("user_exams").insert({ exam_id: exam.data.id, role_id: role.data.id }).select("id").single();
  if (userExam.error) throw userExam.error;
  userExamA = userExam.data.id;
});

afterAll(async () => {
  await deleteTestUser(a);
  await deleteTestUser(b);
});

describe("AI usage", () => {
  it("is recorded by the server only and read by its owner", async () => {
    const admin = adminClient();
    const { error } = await admin.rpc("record_ai_usage", { p_user: a.id, p_input: 100, p_output: 50 });
    expect(error).toBeNull();
    await admin.rpc("record_ai_usage", { p_user: a.id, p_input: 10, p_output: 5 });

    const mine = await a.client.from("ai_usage").select("requests, input_tokens, output_tokens").single();
    expect(mine.data).toEqual({ requests: 2, input_tokens: 110, output_tokens: 55 });
    const others = await b.client.from("ai_usage").select("user_id");
    expect(others.data).toEqual([]);
  });

  it("cannot be forged or reset by the person", async () => {
    const call = await a.client.rpc("record_ai_usage", { p_user: a.id, p_input: -1000, p_output: 0 });
    expect(call.error).not.toBeNull();
    const month = (await a.client.rpc("ai_month")).data!;
    const insert = await b.client.from("ai_usage").insert({ user_id: b.id, month, input_tokens: 0 });
    expect(insert.error).not.toBeNull();
    const update = await a.client.from("ai_usage").update({ input_tokens: 0 }).eq("user_id", a.id).select();
    expect(update.error ?? update.data).not.toEqual([{ input_tokens: 0 }]);
    const global = await a.client.from("ai_usage_global").select("month");
    expect(global.error ?? global.data).not.toBeNull();
    expect(global.data ?? []).toEqual([]);
  });
});

describe("AI proposals and jobs", () => {
  it("belong to their owner", async () => {
    const proposal = await a.client
      .from("ai_proposals")
      .insert({ user_exam_id: userExamA, kind: "question_list", title: "Lista", payload: { ids: [] } })
      .select("id, status")
      .single();
    expect(proposal.error).toBeNull();
    expect(proposal.data?.status).toBe("pending");

    expect((await b.client.from("ai_proposals").select("id")).data).toEqual([]);
    const rejected = await b.client.from("ai_proposals").update({ status: "rejected" }).eq("id", proposal.data!.id).select();
    expect(rejected.data).toEqual([]);
    expect((await anonClient().from("ai_proposals").select("id")).data ?? []).toEqual([]);

    const job = await a.client.from("ai_jobs").insert({ kind: "edital_reading", total_steps: 3 }).select("id").single();
    expect(job.error).toBeNull();
    expect((await b.client.from("ai_jobs").select("id")).data).toEqual([]);
  });

  it("cannot hang from another person's concurso", async () => {
    const proposal = await b.client
      .from("ai_proposals")
      .insert({ user_exam_id: userExamA, kind: "question_list", title: "Intrusa", payload: {} });
    expect(proposal.error).not.toBeNull();
  });
});
