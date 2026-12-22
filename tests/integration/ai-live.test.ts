import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { adminClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Real calls to the configured AI provider. Spends quota, so it runs only with AI_LIVE=1:
//   AI_LIVE=1 npm run test:integration -- tests/integration/ai-live.test.ts

vi.mock("server-only", () => ({}));

const live = process.env.AI_LIVE === "1";
let user: TestUser;

describe.runIf(live)("AI provider, live", () => {
  beforeAll(async () => {
    user = await createTestUser("ai-live");
  });
  afterAll(async () => deleteTestUser(user));

  it("answers JSON that matches a zod schema, and records the usage", { timeout: 300_000 }, async () => {
    const { generateJson } = await import("@/lib/ai");
    const schema = z.object({
      orgao: z.string(),
      banca: z.string().nullable(),
      formato: z.enum(["multiple_choice", "true_false"]),
      cargos: z.array(z.object({ nome: z.string(), vagas: z.number().int().nullable() })),
    });
    const { data, result } = await generateJson(schema, {
      userId: user.id,
      tier: "light",
      system: "Extraia os dados pedidos. O que não estiver no texto fica null; não invente.",
      turns: [{ role: "user", text: "Concurso do TJ-MT pela FGV, questões de múltipla escolha. Analista Judiciário: 12 vagas. Técnico: cadastro reserva." }],
    });
    expect(data.banca).toMatch(/FGV/);
    expect(data.formato).toBe("multiple_choice");
    expect(data.cargos.length).toBe(2);
    expect(result.usage.input).toBeGreaterThan(0);
    const usage = await adminClient().from("ai_usage").select("requests").eq("user_id", user.id).single();
    expect(usage.data?.requests).toBeGreaterThanOrEqual(1);
  });

  it("calls a tool, gets its result and answers in text", { timeout: 300_000 }, async () => {
    const { runWithTools } = await import("@/lib/ai");
    const calls: string[] = [];
    const { turns, text } = await runWithTools({
      userId: user.id,
      tier: "light",
      system: "Você ajuda a estudar. Use as ferramentas quando fizer sentido e responda em português.",
      turns: [{ role: "user", text: "Monte uma lista com 10 questões de SQL para mim." }],
      tools: [
        {
          name: "propor_lista",
          description: "Propõe uma lista de questões do banco; a pessoa aceita ou recusa depois.",
          parameters: {
            type: "object",
            properties: { materia: { type: "string" }, quantidade: { type: "integer" } },
            required: ["materia", "quantidade"],
          },
        },
      ],
      runTool: async (call) => {
        calls.push(call.name);
        return { proposta: "criada", questoes: call.args.quantidade };
      },
    });
    expect(calls).toEqual(["propor_lista"]);
    expect(turns.map((t) => t.role)).toEqual(["assistant", "tool", "assistant"]);
    expect(text.length).toBeGreaterThan(0);
  });

  it("streams text", { timeout: 300_000 }, async () => {
    const { callAi } = await import("@/lib/ai");
    const deltas: string[] = [];
    const result = await callAi({
      userId: user.id,
      tier: "light",
      turns: [{ role: "user", text: "Escreva os números de um a cinco por extenso, um por linha." }],
      onText: (d) => deltas.push(d),
    });
    expect(deltas.join("")).toBe(result.text);
    expect(result.text.toLowerCase()).toContain("cinco");
  });
});

// Reads a real edital (PF 2025, Cebraspe): about 160 thousand tokens. Only with AI_LIVE_EDITAL=1 and the PDF in
// .fixtures/editais/pf25-edital.pdf (download link in docs/features/exams/edital_reading.md).
const editalFile = ".fixtures/editais/pf25-edital.pdf";
describe.runIf(live && process.env.AI_LIVE_EDITAL === "1" && existsSync(editalFile))("edital reading, live", () => {
  let reader: TestUser;
  beforeAll(async () => {
    reader = await createTestUser("ai-edital");
  });
  afterAll(async () => deleteTestUser(reader));

  it("finds the concurso, the cargos and the content of one of them", { timeout: 900_000 }, async () => {
    const { generateJson } = await import("@/lib/ai");
    const { editalGeneralSchema, editalRoleSchema } = await import("@/lib/ai/tasks/edital-schemas");
    const { readPdf } = await import("@/lib/questions/extract/pdf");
    const { EDITAL_SYSTEM, editalText, generalPrompt, rolePages, rolePrompt } = await import("@/lib/ai/tasks/edital-prompts");
    const pages = await readPdf(new Uint8Array(readFileSync(editalFile)));

    const general = await generateJson(editalGeneralSchema, {
      userId: reader.id,
      tier: "heavy",
      effort: "low",
      maxOutputTokens: 16_384,
      system: EDITAL_SYSTEM,
      turns: [{ role: "user", text: generalPrompt(editalText(pages)) }],
    });
    expect(general.data.banca.value).toMatch(/cebraspe/i);
    expect(general.data.organization.value).toMatch(/pol[ií]cia federal/i);
    expect(general.data.roles.length).toBeGreaterThanOrEqual(5);
    const agente = general.data.roles.find((r) => /agente/i.test(r.name));
    expect(agente?.vacancies).toMatch(/630/);

    const role = await generateJson(editalRoleSchema, {
      userId: reader.id,
      tier: "heavy",
      effort: "low",
      maxOutputTokens: 32_768,
      system: EDITAL_SYSTEM,
      turns: [{ role: "user", text: rolePrompt(agente!.name, editalText(pages, rolePages(agente!, pages.length))) }],
    });
    expect(role.data.disciplines.some((d) => /portuguesa/i.test(d.name))).toBe(true);
    expect(role.data.rules.blocks.every((b) => b.format === "true_false")).toBe(true);
  });
});
