import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Global materials (decision 0009): everyone reads, only the server writes; a person uses one through a link row;
// additions are requests the admin decides.

let a: TestUser;
let b: TestUser;
let globalId: string;

beforeAll(async () => {
  a = await createTestUser("global-a");
  b = await createTestUser("global-b");
  const created = await adminClient()
    .from("global_materials")
    .insert({ topic_key: `teste rls ${crypto.randomUUID()}`, title: "Teste RLS", content: "# Teste\n\n## Um\n\na\n\n## Dois\n\nb\n", created_by: a.id })
    .select("id")
    .single();
  if (created.error) throw created.error;
  globalId = created.data.id;
});

afterAll(async () => {
  await adminClient().from("global_materials").delete().eq("id", globalId);
  await deleteTestUser(a);
  await deleteTestUser(b);
});

describe("global materials", () => {
  it("are read by everyone and written only by the server", async () => {
    const read = await b.client.from("global_materials").select("title").eq("id", globalId).single();
    expect(read.data?.title).toBe("Teste RLS");
    const insert = await a.client.from("global_materials").insert({ topic_key: "x", title: "x", content: "x" });
    expect(insert.error).not.toBeNull();
    const update = await a.client.from("global_materials").update({ content: "apagado" }).eq("id", globalId).select();
    expect(update.error ?? update.data).not.toEqual([{ content: "apagado" }]);
    const still = await b.client.from("global_materials").select("content").eq("id", globalId).single();
    expect(still.data?.content).toContain("## Dois");
  });

  it("are used through a private link row, which never takes text of its own", async () => {
    const link = await a.client
      .from("materials")
      .insert({ kind: "markdown", title: "Teste RLS", content: null, global_id: globalId, ai_generated: true, reviewed: false })
      .select("id")
      .single();
    expect(link.error).toBeNull();
    const twice = await a.client.from("materials").insert({ kind: "markdown", title: "De novo", content: null, global_id: globalId });
    expect(twice.error).not.toBeNull();
    const empty = await a.client.from("materials").insert({ kind: "markdown", title: "Vazio", content: null });
    expect(empty.error).not.toBeNull();
    const save = await a.client.rpc("save_material_version", { p_material_id: link.data!.id, p_content: "meu texto" });
    expect(save.error).not.toBeNull();
    const others = await b.client.from("materials").select("id").eq("id", link.data!.id);
    expect(others.data).toEqual([]);
  });

  it("take additions as requests: own ones only, decided by the admin", async () => {
    const asked = await a.client
      .from("global_material_requests")
      .insert({ global_material_id: globalId, reason: "Mais exemplos", text: "Exemplo novo." })
      .select("id, status, requested_by")
      .single();
    expect(asked.error).toBeNull();
    expect(asked.data).toMatchObject({ status: "pending", requested_by: a.id });
    const forged = await b.client
      .from("global_material_requests")
      .insert({ global_material_id: globalId, text: "x", requested_by: a.id } as never);
    expect(forged.error).not.toBeNull();
    const peek = await b.client.from("global_material_requests").select("id").eq("id", asked.data!.id);
    expect(peek.data).toEqual([]);
    const approve = await a.client.from("global_material_requests").update({ status: "approved" } as never).eq("id", asked.data!.id).select();
    expect(approve.error ?? approve.data).not.toEqual([{ status: "approved" }]);
  });
});
