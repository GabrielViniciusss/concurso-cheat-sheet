#!/usr/bin/env node
// End-to-end test of the flows that call the AI, in a real browser, with a throwaway @example.com account that is
// deleted at the end. Slow (minutes on the free Gemini tier) and it spends quota, so it is apart from smoke.mjs.
// Usage: node scripts/smoke-ai.mjs [--base http://localhost:3100] [--headed] [--shots .screenshots] [--width 390]
// Needs .fixtures/editais/pf25-edital.pdf (see docs/features/exams/edital_reading.md). An edital already read by
// anyone comes from the cache and spends nothing.
import { existsSync, mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local", quiet: true });

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const base = opt("base", "http://localhost:3100");
const shots = opt("shots", null);
const width = Number(opt("width", "1280"));
if (shots) mkdirSync(shots, { recursive: true });

const edital = new URL("../.fixtures/editais/pf25-edital.pdf", import.meta.url);
if (!existsSync(edital)) {
  console.log("Sem .fixtures/editais/pf25-edital.pdf: nada a testar.");
  process.exit(0);
}

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const email = `smoke-ia-${randomUUID().slice(0, 8)}@example.com`;
const password = `Senha-${randomUUID()}`;
const { data: created, error: createError } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { display_name: "Teste IA" },
});
if (createError) throw createError;
const userId = created.user.id;

const browser = await chromium.launch({ headless: !args.includes("--headed") });
let failed = false;
let page;
const step = async (name, fn) => {
  process.stdout.write(`• ${name} … `);
  const started = Date.now();
  await fn();
  console.log(`ok (${Math.round((Date.now() - started) / 1000)} s)`);
};

try {
  const context = await browser.newContext({ viewport: { width, height: 900 }, locale: "pt-BR", timezoneId: "America/Recife" });
  page = await context.newPage();
  page.setDefaultTimeout(20_000);
  const consoleErrors = [];
  page.on("pageerror", (error) => consoleErrors.push(`${new URL(page.url()).pathname}: ${error.message}`));
  const shot = async (name) => shots && (await page.screenshot({ path: `${shots}/smoke-ia-${width}-${name}.png`, fullPage: true }));

  await step("entrar", async () => {
    await page.goto(`${base}/entrar`);
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL("**/inicio");
  });

  let examUrl;
  await step("ler edital com IA, escolher o cargo e criar o concurso", async () => {
    await page.goto(`${base}/concursos/novo`, { waitUntil: "networkidle" });
    const reading = page.locator("form").filter({ has: page.getByRole("button", { name: "Ler o edital", exact: true }) });
    await reading.locator('input[type="file"]').setInputFiles(edital.pathname);
    await expect(reading.getByText("pf25-edital.pdf")).toBeVisible({ timeout: 60_000 });
    await reading.getByRole("button", { name: "Ler o edital", exact: true }).click();
    await page.waitForURL(/\/concursos\/novo\/edital\//, { timeout: 60_000 });
    // A first reading takes minutes on the free Gemini tier (and the page retries when it is busy).
    await expect(page.getByRole("heading", { name: "Qual cargo você vai fazer?" })).toBeVisible({ timeout: 900_000 });
    await shot("edital-cargos");
    await page.getByRole("listitem").filter({ hasText: "Agente de Polícia Federal" }).getByRole("button", { name: "Escolher" }).click();
    await expect(page.getByText("Confira antes de criar")).toBeVisible({ timeout: 900_000 });
    await expect(page.getByLabel("Banca", { exact: true })).toHaveValue(/cebraspe/i);
    await expect(page.getByLabel("Cargo", { exact: true })).toHaveValue(/agente/i);
    await expect(page.getByRole("link", { name: /Edital, página \d+/ }).first()).toBeVisible();
    await shot("edital-revisao");
    await page.getByRole("button", { name: "Criar concurso" }).click();
    await page.waitForURL(/aviso=edital-lido/, { timeout: 60_000 });
    examUrl = page.url().replace(/\/edital.*$/, "");
    await expect(page.getByText(/língua portuguesa/i).first()).toBeVisible();
    await page.goto(`${base}/conta`);
    await expect(page.getByText(/Você usou \d+% da cota deste mês/)).toBeVisible();
  });

  await step("chat propõe um cronograma, aceitar aplica", async () => {
    await page.goto(`${examUrl}/chat`);
    await expect(page.getByRole("heading", { name: "Comece uma conversa" })).toBeVisible();
    await shot("chat-vazio");
    await page
      .getByLabel("Mensagem")
      .fill("Sem me perguntar nada, proponha agora um cronograma de 2 dias a partir de amanhã, com 1 bloco de estudo por dia de Língua Portuguesa, usando tópicos do edital.");
    await page.getByRole("button", { name: "Enviar" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Pensando" })).toBeVisible();
    const card = page.getByRole("region", { name: /^Proposta:/ }).first();
    await expect(card).toBeVisible({ timeout: 300_000 });
    await shot("chat-proposta");
    await card.getByRole("button", { name: "Aceitar" }).click();
    await expect(card.getByText(/como na proposta/)).toBeVisible({ timeout: 60_000 });
    await expect(card.getByText("Aceita", { exact: true })).toBeVisible();
    await page.goto(`${examUrl}/cronograma`);
    await expect(page.getByText(/0 de 2 blocos concluídos/)).toBeVisible();
    await shot("cronograma-aceito");
  });

  await step("preparar com IA: gerar um material e aceitar", async () => {
    await page.goto(`${examUrl}/preparar`);
    await expect(page.getByRole("heading", { name: "Preparar com IA" })).toBeVisible();
    await shot("preparar");
    await page.getByRole("button", { name: /^Gerar \d+ materia/ }).first().click();
    await page.getByRole("button", { name: "Parar depois deste" }).click();
    // The chat's schedule proposal, decided minutes ago, is also on this page.
    const card = page.getByRole("region", { name: /^Proposta:/ }).filter({ hasText: "Material da biblioteca comum" }).first();
    await expect(card).toBeVisible({ timeout: 300_000 });
    await shot("preparar-proposta");
    await card.getByRole("button", { name: "Aceitar" }).click();
    await card.getByRole("link", { name: "Abrir" }).click({ timeout: 60_000 });
    await expect(page.getByText(/biblioteca comum/i).first()).toBeVisible();
    await expect(page.getByText(/Gerado por IA/)).toBeVisible();
    await shot("material-comum");
  });

  await step("montar o cronograma com a IA e aceitar", async () => {
    // The chat step already made a schedule; the form only shows without one.
    const userExamId = examUrl.split("/").pop();
    await admin.from("schedules").delete().eq("user_exam_id", userExamId);
    await page.goto(`${examUrl}/cronograma`);
    await page.getByLabel("Montar com a IA").check();
    const start = await page.getByLabel("Começa em").inputValue();
    const end = new Date(`${start}T12:00:00Z`);
    end.setUTCDate(end.getUTCDate() + 13);
    await page.getByLabel("Termina em").fill(end.toISOString().slice(0, 10));
    await page.getByRole("button", { name: "Pedir o plano à IA" }).click();
    await page.waitForURL(/\/preparar/, { timeout: 300_000 });
    const card = page.getByRole("region", { name: "Proposta: Cronograma montado com IA" });
    await expect(card).toBeVisible();
    await shot("cronograma-ia-proposta");
    await card.getByRole("button", { name: "Aceitar" }).click();
    await expect(card.getByText("Aceita", { exact: true })).toBeVisible({ timeout: 60_000 });
    await page.goto(`${examUrl}/cronograma`);
    await expect(page.getByText("Simulado").first()).toBeVisible();
    await shot("cronograma-ia");
  });

  if (consoleErrors.length) {
    console.log(`\nErros no navegador (${consoleErrors.length}):`);
    for (const line of [...new Set(consoleErrors)]) console.log(`  ${line.slice(0, 400)}`);
    failed = true;
  }
  await context.close();
} catch (error) {
  failed = true;
  console.log("FALHOU");
  console.error(error.message ?? error);
  if (shots && page) await page.screenshot({ path: `${shots}/smoke-ia-${width}-falha.png`, fullPage: true }).catch(() => {});
  if (page) console.error(`Última tela: ${(await page.locator("main").innerText().catch(() => "")).slice(-1500)}`);
} finally {
  await browser.close();
  for (const bucket of ["materials", "editais"]) {
    const { data } = await admin.storage.from(bucket).list(userId, { limit: 1000 });
    if (data?.length) await admin.storage.from(bucket).remove(data.map((item) => `${userId}/${item.name}`));
  }
  await admin.from("exams").delete().eq("created_by", userId).eq("is_public", false);
  // Materials the run wrote into the common library are test output, not content (the site starts empty).
  await admin.from("global_materials").delete().eq("created_by", userId);
  const removed = await admin.auth.admin.deleteUser(userId);
  if (removed.error) {
    console.log(`Conta temporária NÃO apagada (${email}): ${removed.error.message}`);
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
