import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

let a: TestUser;
let b: TestUser;

beforeAll(async () => {
  a = await createTestUser("a");
  b = await createTestUser("b");
});

afterAll(async () => {
  await deleteTestUser(a);
  await deleteTestUser(b);
});

describe("database safety net", () => {
  it("has RLS turned on for every table in public", async () => {
    const { data, error } = await adminClient().rpc("tables_without_rls");
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("does not let users call the RLS audit function", async () => {
    const { error } = await a.client.rpc("tables_without_rls");
    expect(error).not.toBeNull();
  });
});

describe("profiles", () => {
  it("are created on sign-up with defaults and the chosen name", async () => {
    const { data } = await a.client.from("profiles").select("*").eq("id", a.id).single();
    expect(data).toMatchObject({ display_name: "Teste A", timezone: "America/Recife", role: "user" });
  });

  it("only show the user's own row", async () => {
    const { data, error } = await a.client.from("profiles").select("id");
    expect(error).toBeNull();
    expect(data?.map((row) => row.id)).toEqual([a.id]);
  });

  it("are invisible to visitors without a session", async () => {
    const { data } = await anonClient().from("profiles").select("id");
    expect(data ?? []).toEqual([]);
  });

  it("cannot be changed by another user", async () => {
    await a.client.from("profiles").update({ display_name: "Invadido" }).eq("id", b.id);
    const { data } = await adminClient().from("profiles").select("display_name").eq("id", b.id).single();
    expect(data?.display_name).toBe("Teste B");
  });

  it("let users edit their own name and time zone", async () => {
    const { error } = await a.client
      .from("profiles")
      .update({ display_name: "Ana", timezone: "America/Sao_Paulo" })
      .eq("id", a.id);
    expect(error).toBeNull();
    const { data } = await a.client.from("profiles").select("display_name, timezone").eq("id", a.id).single();
    expect(data).toEqual({ display_name: "Ana", timezone: "America/Sao_Paulo" });
  });

  it("never let users promote themselves to admin", async () => {
    const { error } = await a.client.from("profiles").update({ role: "admin" }).eq("id", a.id);
    expect(error).not.toBeNull();
    const { data: isAdmin } = await a.client.rpc("is_admin");
    expect(isAdmin).toBe(false);
  });
});

describe("display names", () => {
  it("are readable by signed-in users without exposing emails", async () => {
    const { data, error } = await a.client.rpc("display_names", { user_ids: [a.id, b.id] });
    expect(error).toBeNull();
    expect(data?.map((row) => Object.keys(row).sort())).toEqual([
      ["display_name", "id"],
      ["display_name", "id"],
    ]);
  });

  it("are not readable without a session", async () => {
    const { data, error } = await anonClient().rpc("display_names", { user_ids: [a.id] });
    expect(error !== null || (data ?? []).length === 0).toBe(true);
  });
});

describe("account deletion", () => {
  it("removes the profile together with the user", async () => {
    const temp = await createTestUser("c");
    await deleteTestUser(temp);
    const { data } = await adminClient().from("profiles").select("id").eq("id", temp.id);
    expect(data).toEqual([]);
  });
});
