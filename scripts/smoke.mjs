#!/usr/bin/env node
// End-to-end smoke test of the main flows in a real browser, with a throwaway
// @example.com account that is deleted at the end (files and private concursos too).
// Usage: node scripts/smoke.mjs [--base http://localhost:3100] [--headed] [--shots .screenshots]
// Each stage adds its flow here. Fails with exit code 1 on the first broken step.
import { mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
if (shots) mkdirSync(shots, { recursive: true });

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const email = `smoke-${randomUUID().slice(0, 8)}@example.com`;
const password = `Senha-${randomUUID()}`;
const { data: created, error: createError } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { display_name: "Teste Fumaça" },
});
if (createError) throw createError;
const userId = created.user.id;

const pdfPath = join(tmpdir(), `smoke-${randomUUID()}.pdf`);
writeFileSync(pdfPath, "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

const browser = await chromium.launch({ headless: !args.includes("--headed") });
let failed = false;
const step = async (name, fn) => {
  process.stdout.write(`• ${name} … `);
  await fn();
  console.log("ok");
};

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "pt-BR", timezoneId: "America/Recife" });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(`${new URL(page.url()).pathname}: ${message.text()}`);
  });
  page.on("pageerror", (error) => consoleErrors.push(`${new URL(page.url()).pathname}: ${error.message}`));
  const shot = async (name) => shots && (await page.screenshot({ path: `${shots}/smoke-${name}.png`, fullPage: true }));

  await step("entrar", async () => {
    await page.goto(`${base}/entrar`);
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL("**/inicio");
    await expect(page.getByText("Você ainda não tem concursos")).toBeVisible();
  });

  // Stage 2 ---------------------------------------------------------------------------
  let examUrl;
  await step("criar concurso com edital em PDF", async () => {
    await page.getByRole("link", { name: "Cadastrar concurso" }).click();
    await page.getByLabel("Nome do concurso", { exact: true }).fill("TRT Teste 2027");
    await page.getByLabel("Banca", { exact: true }).fill("Banca Fumaça");
    await page.getByLabel("Data da prova", { exact: true }).fill("2027-03-14");
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByText(/smoke-.*\.pdf/)).toBeVisible();
    await page.getByLabel("Cargo", { exact: true }).fill("Analista de TI");
    await page.getByRole("button", { name: "Criar concurso" }).click();
    await page.waitForURL(/\/concursos\/[0-9a-f-]+\/edital/);
    examUrl = page.url().replace(/\/edital.*$/, "");
    await expect(page.getByRole("heading", { name: "TRT Teste 2027" })).toBeVisible();
  });

  await step("cadastrar conteúdo programático", async () => {
    await page.getByRole("link", { name: "Cadastrar conteúdo" }).first().click();
    await page.getByLabel("Matéria", { exact: true }).fill("Banco de dados");
    await page.getByLabel(/Tópicos/).fill("1. SQL: SELECT e joins\n- Normalização\nÍndices");
    await page.getByRole("button", { name: "Salvar conteúdo" }).click();
    await expect(page.getByText("3 tópicos salvos.")).toBeVisible();
  });

  await step("cadastrar regras da prova", async () => {
    await page.goto(`${examUrl}/edital?editar=regras`);
    await page.getByRole("button", { name: "Adicionar bloco" }).click();
    await page.getByLabel("Nome", { exact: true }).fill("Conhecimentos específicos");
    await page.getByLabel("Questões", { exact: true }).fill("70");
    await page.getByLabel("Formato", { exact: true }).selectOption("true_false");
    await page.getByLabel("Desconto por erro", { exact: true }).fill("1");
    await page.getByRole("button", { name: "Salvar regras" }).click();
    await expect(page.getByText("Regras da prova salvas.")).toBeVisible();
    await page.goto(`${examUrl}/edital`);
    await expect(page.getByRole("cell", { name: "Certo ou errado" })).toBeVisible();
    await expect(page.getByText("0 de 3 tópicos com material.")).toBeVisible();
    await shot("edital");
  });

  let materialUrl;
  await step("criar material em Markdown pelo concurso", async () => {
    await page.goto(`${examUrl}/materiais`);
    await page.getByRole("link", { name: "Texto" }).click();
    await page.getByLabel("Título", { exact: true }).fill("SQL essencial");
    await page.getByLabel("Texto", { exact: true }).fill("# SQL\n\n## Select\n\nTexto.\n\n## Joins\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n## Fórmulas\n\n$x^2$\n");
    await page.getByRole("button", { name: "Salvar material" }).click();
    await page.waitForURL(/\/materiais\/[0-9a-f-]+\?aviso/);
    materialUrl = page.url().split("?")[0];
    await expect(page.getByRole("navigation", { name: "Índice" }).getByText("Joins")).toBeVisible();
    // Next keeps the previous page (the editor preview) hidden in the DOM: look only at the reader.
    await expect(page.locator("article .md table")).toBeVisible();
    await expect(page.locator("article .md .katex").first()).toBeVisible();
    await shot("material");
  });

  await step("ligar material a tópicos com seções", async () => {
    await page.goto(`${materialUrl}/ligar`);
    await page.getByLabel("SQL: SELECT e joins").check();
    await page.getByLabel(/Seções para “SQL/).fill("1-2");
    await page.getByRole("button", { name: "Salvar ligações" }).click();
    await page.waitForURL(/aviso=ligacoes-salvas/);
    await page.goto(`${examUrl}/edital`);
    await expect(page.getByText("1 de 3 tópicos com material.")).toBeVisible();
    await expect(page.getByRole("link", { name: /SQL essencial · seções 1, 2/ })).toBeVisible();
  });

  await step("editar cria versão e restaurar volta o texto", async () => {
    await page.goto(`${materialUrl}/editar`);
    await page.getByLabel("Texto", { exact: true }).fill("# SQL\n\n## Só uma seção\n");
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await page.waitForURL(/aviso=material-salvo/);
    await expect(page.getByText("versão 2")).toBeVisible();
    await page.goto(`${materialUrl}/historico?versao=1`);
    await page.getByRole("button", { name: "Voltar para esta versão" }).click();
    await page.waitForURL(/aviso=versao-restaurada/);
    await expect(page.getByText("versão 3")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Joins" })).toBeVisible();
  });

  await step("cópia adaptada guarda a origem", async () => {
    await page.goto(materialUrl);
    await page.getByRole("button", { name: "Cópia adaptada" }).click();
    await page.waitForURL(/aviso=copia-criada/);
    await expect(page.getByText("Cópia adaptada de")).toBeVisible();
  });

  await step("enviar PDF para a biblioteca", async () => {
    await page.goto(`${base}/materiais/novo?tipo=pdf`, { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: "Escolher PDF" })).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByText(/smoke-.*\.pdf/)).toBeVisible();
    await expect(page.getByLabel("Título", { exact: true })).toHaveValue(/smoke-/);
    await page.getByRole("button", { name: "Salvar material" }).click();
    await page.waitForURL(/\/materiais\/[0-9a-f-]+\?aviso/);
    await expect(page.getByRole("link", { name: "Abrir PDF" })).toBeVisible();
  });

  await step("PDF enviado e abandonado é apagado", async () => {
    await page.goto(`${base}/materiais/novo?tipo=pdf`, { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: "Escolher PDF" })).toBeVisible();
    const before = (await admin.storage.from("materials").list(userId)).data?.length ?? 0;
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByText(/smoke-.*\.pdf/)).toBeVisible();
    await expect.poll(async () => (await admin.storage.from("materials").list(userId)).data?.length ?? 0).toBe(before + 1);
    await page.getByRole("link", { name: "Cancelar" }).click();
    await page.waitForURL(/\/materiais$/);
    await expect.poll(async () => (await admin.storage.from("materials").list(userId)).data?.length ?? 0).toBe(before);
    await page.goBack();
    await expect(page.getByText("Nenhum arquivo escolhido.")).toBeVisible();
  });

  await step("biblioteca lista e filtra", async () => {
    await page.goto(`${base}/materiais?tipo=pdf`);
    await expect(page.getByText("1 material")).toBeVisible();
    await page.goto(`${base}/materiais?q=essencial`);
    await expect(page.getByText("2 materiais")).toBeVisible();
    await shot("biblioteca");
  });

  await step("início mostra o concurso com contagem", async () => {
    await page.goto(`${base}/inicio`);
    await expect(page.getByRole("link", { name: "TRT Teste 2027" })).toBeVisible();
    await expect(page.getByText(/faltam \d+ dias/)).toBeVisible();
  });

  await step("excluir concurso mantém os materiais", async () => {
    await page.goto(`${examUrl}/editar`);
    await page.getByLabel("Digite EXCLUIR para confirmar").fill("EXCLUIR");
    await page.getByRole("button", { name: "Excluir concurso" }).click();
    await page.waitForURL(/aviso=concurso-excluido/);
    await page.goto(`${base}/materiais`);
    await expect(page.getByText("3 materiais")).toBeVisible();
  });

  if (consoleErrors.length) {
    console.log(`\nErros no console do navegador (${consoleErrors.length}):`);
    for (const line of [...new Set(consoleErrors)]) console.log(`  ${line.slice(0, 400)}`);
    failed = true;
  }
  await context.close();
} catch (error) {
  failed = true;
  console.log("FALHOU");
  console.error(error.message ?? error);
} finally {
  await browser.close();
  for (const bucket of ["materials", "editais"]) {
    const { data } = await admin.storage.from(bucket).list(userId, { limit: 1000 });
    if (data?.length) await admin.storage.from(bucket).remove(data.map((item) => `${userId}/${item.name}`));
  }
  await admin.from("exams").delete().eq("created_by", userId).eq("is_public", false);
  await admin.auth.admin.deleteUser(userId);
  await admin.from("bancas").delete().eq("name", "Banca Fumaça");
}
process.exit(failed ? 1 : 0);
