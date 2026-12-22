import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Radar (stage 7): items and sources are written only by the server and read by anyone signed in; hidden items
// disappear; catalog requests belong to the concurso's creator and only an admin decides them.

let a: TestUser;
let b: TestUser;
let examA: string;
const externalId = `test-${crypto.randomUUID()}`;

beforeAll(async () => {
  a = await createTestUser("radar-a");
  b = await createTestUser("radar-b");
  const exam = await a.client.from("exams").insert({ title: "Radar teste" }).select("id").single();
  if (exam.error) throw exam.error;
  examA = exam.data.id;
  const item = await adminClient()
    .from("radar_items")
    .insert({ source: "catalog", external_id: externalId, title: "Concurso visível", uf: "PE", region: "nordeste", education: ["superior"] });
  if (item.error) throw item.error;
});

afterAll(async () => {
  await adminClient().from("radar_items").delete().eq("external_id", externalId);
  await adminClient().from("radar_items").delete().eq("external_id", `${externalId}-x`);
  await deleteTestUser(a);
  await deleteTestUser(b);
});

describe("radar", () => {
  it("is read by anyone signed in, never without a session", async () => {
    const seen = await b.client.from("radar_items").select("id").eq("external_id", externalId);
    expect(seen.data).toHaveLength(1);
    const sources = await b.client.from("radar_sources").select("source");
    expect(sources.data?.map((s) => s.source).sort()).toEqual(["catalog", "dou", "pci"]);
    const anon = await anonClient().from("radar_items").select("id").eq("external_id", externalId);
    expect(anon.data ?? []).toHaveLength(0);
  });

  it("is written only by the server", async () => {
    const insert = await a.client.from("radar_items").insert({ source: "catalog", external_id: `${externalId}-x`, title: "Falso" });
    expect(insert.error).not.toBeNull();
    await a.client.from("radar_items").update({ hidden: true }).eq("external_id", externalId);
    const sources = await a.client.from("radar_sources").update({ item_count: 999 }).eq("source", "catalog").select();
    expect(sources.error ?? sources.data?.length === 0).toBeTruthy();
    const still = await b.client.from("radar_items").select("hidden").eq("external_id", externalId).single();
    expect(still.data?.hidden).toBe(false);
  });

  it("hides what an admin hid", async () => {
    await adminClient().from("radar_items").update({ hidden: true }).eq("external_id", externalId);
    const seen = await b.client.from("radar_items").select("id").eq("external_id", externalId);
    expect(seen.data).toHaveLength(0);
    await adminClient().from("radar_items").update({ hidden: false }).eq("external_id", externalId);
  });
});

describe("catalog requests", () => {
  it("only the creator asks, once, and cannot decide", async () => {
    const other = await b.client.from("exam_publication_requests").insert({ exam_id: examA, note: "meu?" });
    expect(other.error).not.toBeNull();

    const asked = await a.client.from("exam_publication_requests").insert({ exam_id: examA, note: "Edital oficial no link." }).select("id").single();
    expect(asked.error).toBeNull();
    const twice = await a.client.from("exam_publication_requests").insert({ exam_id: examA });
    expect(twice.error).not.toBeNull();

    const peek = await b.client.from("exam_publication_requests").select("id").eq("exam_id", examA);
    expect(peek.data).toHaveLength(0);

    const self = await a.client.from("exam_publication_requests").update({ status: "approved" }).eq("id", asked.data!.id).select();
    expect(self.data ?? []).toHaveLength(0);
    const row = await adminClient().from("exam_publication_requests").select("status").eq("id", asked.data!.id).single();
    expect(row.data?.status).toBe("pending");

    const withdrawn = await a.client.from("exam_publication_requests").delete().eq("id", asked.data!.id).select();
    expect(withdrawn.data).toHaveLength(1);
  });
});
