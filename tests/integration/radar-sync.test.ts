import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { adminClient } from "./helpers";

vi.mock("server-only", () => ({}));
const { applyDeadlineUpdates, syncRadar } = await import("@/lib/radar/sync");
const { catalogSource } = await import("@/lib/radar/sources/catalog");

// The Radar sync with only the catalog source, against the real database: a public concurso still taking
// registrations shows up with its exam, banca and roles; once it leaves the catalog, it leaves the Radar.

const admin = adminClient();
let examId: string;
let bancaId: string;
let sourceBefore: { last_run_at: string | null; last_ok_at: string | null; last_error: string | null; item_count: number };

beforeAll(async () => {
  const source = await admin.from("radar_sources").select("last_run_at, last_ok_at, last_error, item_count").eq("source", "catalog").single();
  if (source.error) throw source.error;
  sourceBefore = source.data;

  const banca = await admin.from("bancas").insert({ name: `Banca Radar ${randomUUID().slice(0, 8)}` }).select("id").single();
  if (banca.error) throw banca.error;
  bancaId = banca.data.id;
  const exam = await admin
    .from("exams")
    .insert({
      title: "Concurso Radar Teste - PE",
      organization: "Órgão de Teste",
      banca_id: bancaId,
      official_url: "https://example.com/concurso",
      registration_end: "2099-01-31",
      is_public: true,
    })
    .select("id")
    .single();
  if (exam.error) throw exam.error;
  examId = exam.data.id;
  const role = await admin.from("exam_roles").insert({ exam_id: examId, name: "Analista de Teste", salary: "R$ 8.000,00", vacancies: "3" });
  if (role.error) throw role.error;
});

afterAll(async () => {
  await admin.from("radar_items").delete().eq("source", "catalog").eq("external_id", examId);
  if (examId) await admin.from("exams").delete().eq("id", examId);
  if (bancaId) await admin.from("bancas").delete().eq("id", bancaId);
  if (sourceBefore) await admin.from("radar_sources").update(sourceBefore).eq("source", "catalog");
});

describe("syncRadar (catalog)", () => {
  it("puts an open public concurso on the Radar", async () => {
    const [result] = await syncRadar(admin, new Date(), [catalogSource]);
    expect(result).toMatchObject({ source: "catalog", ok: true });

    const item = await admin.from("radar_items").select("*").eq("source", "catalog").eq("external_id", examId).single();
    expect(item.error).toBeNull();
    expect(item.data).toMatchObject({
      exam_id: examId,
      title: "Concurso Radar Teste - PE",
      roles: ["Analista de Teste"],
      salary_max: 8000,
      uf: "PE",
      region: "nordeste",
      closes_at: "2099-01-31",
      page_url: "https://example.com/concurso",
      hidden: false,
    });
    expect(item.data?.banca).toMatch(/^Banca Radar /);

    const source = await admin.from("radar_sources").select("last_ok_at, last_error, item_count").eq("source", "catalog").single();
    expect(source.data?.last_error).toBeNull();
    expect(source.data?.item_count).toBeGreaterThanOrEqual(1);
  });

  it("keeps an admin's hidden flag and removes what left the catalog", async () => {
    await admin.from("radar_items").update({ hidden: true }).eq("source", "catalog").eq("external_id", examId);
    await syncRadar(admin, new Date(), [catalogSource]);
    const still = await admin.from("radar_items").select("hidden").eq("source", "catalog").eq("external_id", examId).single();
    expect(still.data?.hidden).toBe(true);

    await admin.from("exams").update({ is_public: false }).eq("id", examId);
    await syncRadar(admin, new Date(), [catalogSource]);
    const gone = await admin.from("radar_items").select("id").eq("source", "catalog").eq("external_id", examId);
    expect(gone.data).toHaveLength(0);
  });
});

describe("deadline updates from the Diário Oficial", () => {
  const organization = `Universidade Federal de Teste ${randomUUID().slice(0, 8)}`;
  const ids = [`test-${randomUUID()}`, `test-${randomUUID()}`];

  afterAll(async () => {
    await admin.from("radar_items").delete().eq("source", "dou").in("external_id", ids);
  });

  it("moves the deadline of the listed item, keeps the change, and applies an act once", async () => {
    const rows = [
      { external_id: ids[0], title: `${organization}: EDITAL Nº 206/2026`, opens_at: "2027-01-05", closes_at: "2027-02-04", deadline_in_annex: false },
      { external_id: ids[1], title: `${organization}: EDITAL Nº 19/2026`, opens_at: null, closes_at: null, deadline_in_annex: true },
    ].map((row) => ({ ...row, source: "dou", organization, published_on: "2026-12-18" }));
    const inserted = await admin.from("radar_items").insert(rows);
    expect(inserted.error).toBeNull();

    const update = (actId: string, refs: string[], closesAt: string, opensAt: string | null = null) => ({
      actId,
      kind: "prorrogacao" as const,
      organization,
      refs,
      publishedOn: "2027-01-12",
      opensAt,
      closesAt,
      url: "https://pesquisa.in.gov.br/imprensa/jsp/visualiza/index.jsp?data=12/01/2027&jornal=530&pagina=70",
    });
    const acts = [update(`act-${ids[0]}`, ["206/2026"], "2027-02-20"), update(`act-${ids[1]}`, ["19/2026"], "2027-01-30", "2027-01-13"), update("x", ["999/2026"], "2027-03-01")];
    expect(await applyDeadlineUpdates(admin, "dou", acts)).toBe(2);

    const after = await admin.from("radar_items").select("external_id, opens_at, closes_at, deadline_in_annex, deadline_changes").in("external_id", ids).order("external_id");
    const byId = new Map(after.data?.map((row) => [row.external_id, row]));
    expect(byId.get(ids[0])).toMatchObject({ opens_at: "2027-01-05", closes_at: "2027-02-20" });
    expect(byId.get(ids[0])?.deadline_changes).toMatchObject([{ kind: "prorrogacao", closesBefore: "2027-02-04", closesAfter: "2027-02-20" }]);
    // The annex item gets the date the later act gave, and stops pointing at the annex.
    expect(byId.get(ids[1])).toMatchObject({ opens_at: "2027-01-13", closes_at: "2027-01-30", deadline_in_annex: false });

    expect(await applyDeadlineUpdates(admin, "dou", acts)).toBe(0);
  });
});
