import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { addDays, todayIn } from "@/lib/dates";
import { radarMatchWindow } from "@/lib/notifications/daily";
import { adminClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

vi.mock("server-only", () => ({}));
const { runDailyNotices } = await import("@/lib/notifications/cron");

// The daily notices (the logic behind /api/cron/avisos), run directly against the real database and restricted to a
// temporary account: registration reminder, saved Radar filter match, dedupe on a second run, old read cleanup.

const admin = adminClient();
let user: TestUser;
let userExamId: string;
let today: string;
const radarItemIds: string[] = [];

async function noticesOf(kind: string) {
  const { data, error } = await user.client.from("notifications").select("kind, title, body, href, dedupe_key, read_at").eq("kind", kind);
  if (error) throw error;
  return data;
}

beforeAll(async () => {
  user = await createTestUser("avisos");
  const profile = await admin.from("profiles").select("timezone").eq("id", user.id).single();
  today = todayIn(profile.data?.timezone ?? "America/Recife");

  const exam = await user.client
    .from("exams")
    .insert({ title: "Concurso Avisos Teste", registration_end: addDays(today, 3) })
    .select("id")
    .single();
  if (exam.error) throw exam.error;
  const role = await user.client.from("exam_roles").insert({ exam_id: exam.data.id, name: "Analista" }).select("id").single();
  if (role.error) throw role.error;
  const userExam = await user.client.from("user_exams").insert({ exam_id: exam.data.id, role_id: role.data.id }).select("id").single();
  if (userExam.error) throw userExam.error;
  userExamId = userExam.data.id;
});

afterAll(async () => {
  if (radarItemIds.length) await admin.from("radar_items").delete().in("id", radarItemIds);
  await deleteTestUser(user);
});

describe("daily notices", () => {
  it("reminds of the registration deadline once, even when run twice", async () => {
    const first = await runDailyNotices(admin, new Date(), { userIds: [user.id] });
    expect(first.errors).toEqual([]);
    await runDailyNotices(admin, new Date(), { userIds: [user.id] });

    const notices = await noticesOf("registration_deadline");
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({
      title: "Inscrições terminam em 3 dias: Concurso Avisos Teste",
      href: `/concursos/${userExamId}`,
      dedupe_key: `registration_deadline:${userExamId}:${addDays(today, 3)}:3`,
      read_at: null,
    });
  });

  it("tells about a new Radar item matching a saved filter, once per day", async () => {
    const token = `avisos${randomUUID().slice(0, 8)}`;
    const saved = await user.client
      .from("radar_saved_filters")
      .insert({ name: "Filtro de teste", filter: { busca: token, regiao: "nordeste" }, notify: true })
      .select("id")
      .single();
    if (saved.error) throw saved.error;

    const now = new Date();
    const window = radarMatchWindow(now);
    const firstSeen = new Date(new Date(window.to).getTime() - 3_600_000).toISOString();
    const items = await admin
      .from("radar_items")
      .insert([
        // Matches: the token in the title, a Northeast UF, registration open.
        { source: "dou", external_id: `test-${token}-1`, title: `Concurso ${token} PE`, uf: "PE", region: "nordeste", closes_at: addDays(today, 20), first_seen_at: firstSeen },
        // Other region: left out.
        { source: "dou", external_id: `test-${token}-2`, title: `Concurso ${token} RS`, uf: "RS", region: "sul", closes_at: addDays(today, 20), first_seen_at: firstSeen },
        // Before the window: already announced the day before.
        { source: "dou", external_id: `test-${token}-3`, title: `Concurso ${token} antigo`, uf: "PE", region: "nordeste", closes_at: addDays(today, 20), first_seen_at: new Date(new Date(window.from).getTime() - 3_600_000).toISOString() },
      ])
      .select("id");
    if (items.error) throw items.error;
    radarItemIds.push(...items.data.map((item) => item.id));

    const result = await runDailyNotices(admin, now, { userIds: [user.id] });
    expect(result.errors).toEqual([]);
    await runDailyNotices(admin, now, { userIds: [user.id] });

    const notices = await noticesOf("radar_match");
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({
      title: "1 concurso novo para “Filtro de teste”",
      body: `Concurso ${token} PE.`,
      href: `/radar?busca=${token}&regiao=nordeste`,
      dedupe_key: `radar_match:${saved.data.id}:${window.day}`,
    });

    // Notice turned off: nothing more for this filter (a new day would otherwise send another).
    await user.client.from("radar_saved_filters").update({ notify: false }).eq("id", saved.data.id);
    const tomorrow = new Date(now.getTime() + 86_400_000);
    await admin.from("radar_items").update({ first_seen_at: new Date(new Date(window.to).getTime() + 3_600_000).toISOString() }).in("id", radarItemIds);
    await runDailyNotices(admin, tomorrow, { userIds: [user.id] });
    expect(await noticesOf("radar_match")).toHaveLength(1);
  });

  it("deletes read notices older than 90 days and keeps the rest", async () => {
    const old = new Date(Date.now() - 100 * 86_400_000).toISOString();
    const inserted = await admin.from("notifications").insert([
      { user_id: user.id, kind: "edital_update", title: "Lido e antigo", read_at: old, created_at: old },
      { user_id: user.id, kind: "edital_update", title: "Não lido e antigo", created_at: old },
    ]);
    if (inserted.error) throw inserted.error;

    const result = await runDailyNotices(admin, new Date(), { userIds: [user.id] });
    expect(result.removed).toBe(1);
    const left = await noticesOf("edital_update");
    expect(left.map((notice) => notice.title)).toEqual(["Não lido e antigo"]);
  });
});
