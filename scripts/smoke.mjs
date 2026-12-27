#!/usr/bin/env node
// End-to-end smoke test of the main flows in a real browser, with a throwaway
// @example.com account that is deleted at the end (files and private concursos too).
// Usage: node scripts/smoke.mjs [--base http://localhost:3100] [--headed] [--shots .screenshots] [--width 390] [--dark]
// The flows that call the AI are in scripts/smoke-ai.mjs (slow, and they spend quota).
// Each stage adds its flow here. Fails with exit code 1 on the first broken step.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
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
const width = Number(opt("width", "1280"));
const dark = args.includes("--dark");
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
let currentStep = "antes do primeiro passo";
const step = async (name, fn) => {
  currentStep = name;
  process.stdout.write(`• ${name} … `);
  await fn();
  console.log("ok");
};

let failedPage;
try {
  const context = await browser.newContext({ viewport: { width, height: 900 }, locale: "pt-BR", timezoneId: "America/Recife", colorScheme: dark ? "dark" : "light" });
  const page = await context.newPage();
  failedPage = page;
  page.setDefaultTimeout(20_000);
  const consoleErrors = [];
  // Each line names the step and the page shown at that moment (not necessarily the page that asked for it).
  const where = () => `[${currentStep}] ${new URL(page.url()).pathname}`;
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(`${where()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => consoleErrors.push(`${where()}: ${error.message}`));
  // "Failed to load resource" says nothing about which one: record the URL and what kind of request it was
  // (a Next prefetch, an RSC navigation, a document, a script, a fetch to Supabase…).
  page.on("response", (response) => {
    if (response.status() < 400) return;
    const request = response.request();
    const headers = request.headers();
    const prefetch = headers["next-router-prefetch"] || headers["next-router-segment-prefetch"];
    const kind = prefetch ? "prefetch" : headers.rsc ? "rsc" : request.resourceType();
    consoleErrors.push(`${where()}: ${response.status()} ${request.method()} ${kind} ${response.url()}`);
  });
  const shot = async (name) => shots && (await page.screenshot({ path: `${shots}/smoke-${width}${dark ? "-escuro" : ""}-${name}.png`, fullPage: true }));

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
    // With the AI on, the page also has the "read the edital" upload above the manual form.
    await page.locator('section[aria-labelledby="manual-title"] input[type="file"]').setInputFiles(pdfPath);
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

  await step("retificação sem IA: PDF novo, mudar regra, concluir e ver o que mudou", async () => {
    await page.goto(`${examUrl}/edital`);
    await page.getByRole("link", { name: "Enviar retificação" }).click();
    await page.waitForURL(/\/edital\/retificacao/);
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByText(/smoke-.*\.pdf/)).toBeVisible();
    await page.getByLabel("O que mudou (opcional)").fill("Mais questões no bloco específico.");
    const useAi = page.locator('input[name="useAi"]');
    if (await useAi.count()) await useAi.uncheck();
    await page.getByRole("button", { name: "Começar a retificação" }).click();
    await expect(page.getByRole("heading", { name: "Retificação em andamento" })).toBeVisible();
    await page.goto(`${examUrl}/edital?editar=regras`);
    await page.getByLabel("Questões", { exact: true }).fill("80");
    await page.getByRole("button", { name: "Salvar regras" }).click();
    await expect(page.getByText("Regras da prova salvas.")).toBeVisible();
    await page.goto(`${examUrl}/edital/retificacao`);
    await expect(page.getByText(/70 → 80 questões/)).toBeVisible();
    await shot("retificacao");
    await page.getByRole("button", { name: "Concluir retificação" }).click();
    await page.waitForURL(/\/edital\/versoes/);
    await expect(page.getByRole("heading", { name: "O que mudou no edital" })).toBeVisible();
    // The retificação page stays hidden in the DOM (Activity): look only inside the published version.
    const version = page.getByRole("article", { name: /Versão 2/ });
    await expect(version.getByText(/70 → 80 questões/)).toBeVisible();
    await expect(version.getByText("Mais questões no bloco específico.")).toBeVisible();
    await shot("versoes");
  });

  await step("cancelar retificação com mudança exige desfazer ou concluir", async () => {
    // Opened by URL: wait for hydration, or the file input has no change handler yet.
    await page.goto(`${examUrl}/edital/retificacao`, { waitUntil: "networkidle" });
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByText(/smoke-.*\.pdf/)).toBeVisible();
    const useAi = page.locator('input[name="useAi"]');
    if (await useAi.count()) await useAi.uncheck();
    await page.getByRole("button", { name: "Começar a retificação" }).click();
    await expect(page.getByRole("heading", { name: "Retificação em andamento" })).toBeVisible();
    await page.goto(`${examUrl}/edital?editar=regras`);
    await page.getByLabel("Questões", { exact: true }).fill("90");
    await page.getByRole("button", { name: "Salvar regras" }).click();
    await expect(page.getByText("Regras da prova salvas.")).toBeVisible();
    await page.goto(`${examUrl}/edital/retificacao`);
    await page.getByRole("button", { name: "Cancelar retificação" }).click();
    await expect(page.getByText("Estas mudanças já estão nos dados do concurso")).toBeVisible();
    await shot("cancelar-retificacao");
    await page.getByRole("button", { name: "Desfazer e cancelar" }).click();
    await page.waitForURL(/\/edital\?aviso=retificacao-desfeita/);
    await page.goto(`${examUrl}/edital?editar=regras`);
    await expect(page.getByLabel("Questões", { exact: true })).toHaveValue("80");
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
    // The cleanup runs when the hidden page's effects unmount, which can take a few seconds.
    await expect.poll(async () => (await admin.storage.from("materials").list(userId)).data?.length ?? 0, { timeout: 15_000 }).toBe(before);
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

  // Stage 3 ---------------------------------------------------------------------------
  const dayIn = (offset) => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };

  await step("montar cronograma preenchido pelo edital", async () => {
    await page.goto(`${examUrl}/cronograma`);
    await page.getByLabel("Começa em", { exact: true }).fill(dayIn(0));
    await page.getByLabel("Termina em", { exact: true }).fill(dayIn(6));
    await page.getByLabel("Domingo", { exact: true }).check();
    // With the AI on, "Montar com a IA" comes first and is the default.
    await page.getByLabel("Preencher com os tópicos do edital").check();
    await page.getByLabel("Dias de revisão no fim", { exact: true }).fill("1");
    await page.getByRole("button", { name: "Criar cronograma" }).click();
    await page.waitForURL(/\/cronograma\?aviso=cronograma-criado/);
    await expect(page.getByText("0 de 3 blocos concluídos", { exact: false })).toBeVisible();
    await shot("cronograma");
  });

  await step("“Hoje” mostra a sessão com as leituras do edital", async () => {
    await page.goto(examUrl);
    await expect(page.getByRole("heading", { name: "Banco de dados", level: 2 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "SQL: SELECT e joins" })).toBeVisible();
    await expect(page.getByRole("link", { name: "SQL essencial · seções 1, 2" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Semana" })).toBeVisible();
    await shot("hoje");
  });

  await step("leitura aberta pelo bloco destaca as seções do dia", async () => {
    await page.getByRole("link", { name: "SQL essencial · seções 1, 2" }).click();
    await page.waitForURL(/\?leitura=/);
    await expect(page.getByText(/Para esta sessão: seções 1, 2/)).toBeVisible();
    await expect(page.getByText(/cerca de \d+% do arquivo/)).toBeVisible();
    await expect(page.locator("article .md section.md-focus")).toHaveCount(2);
    await shot("leitura");
  });

  await step("concluir bloco atualiza o progresso", async () => {
    await page.goto(examUrl);
    const box = page.getByRole("checkbox", { name: "Concluído: SQL: SELECT e joins" });
    await box.click();
    await expect(box).toHaveAttribute("aria-checked", "true");
    await expect.poll(async () => {
      await page.reload();
      return page.getByRole("region", { name: "Progresso" }).innerText();
    }).toContain("1 de 3 blocos concluídos");
  });

  await step("editar um dia: novo bloco com leitura", async () => {
    await page.goto(`${examUrl}/cronograma/${dayIn(1)}`);
    const form = page.getByRole("region", { name: "Novo bloco" });
    await form.getByLabel("Matéria", { exact: true }).fill("Português");
    await form.getByLabel("Título", { exact: true }).fill("Crase");
    await form.getByRole("button", { name: "Adicionar leitura" }).click();
    await form.getByLabel("Material", { exact: true }).selectOption({ label: "SQL essencial" });
    await form.getByLabel("Seções", { exact: true }).fill("3");
    await form.getByRole("button", { name: "Adicionar bloco" }).click();
    await expect(page.getByText("Bloco adicionado.")).toBeVisible();
    await expect(page.getByText("SQL essencial · seção 3")).toBeVisible();
  });

  await step("atraso aparece e reorganizar empurra o plano", async () => {
    await page.goto(`${examUrl}/cronograma`);
    const form = page.getByRole("complementary", { name: "Adicionar um dia" });
    await form.getByLabel("Data", { exact: true }).fill(dayIn(-1));
    await form.getByLabel("Título (opcional)", { exact: true }).fill("Dia perdido");
    await form.getByRole("button", { name: "Adicionar dia" }).click();
    await page.waitForURL(new RegExp(`/cronograma/${dayIn(-1)}$`));
    const block = page.getByRole("region", { name: "Novo bloco" });
    await block.getByLabel("Matéria", { exact: true }).fill("Direito");
    await block.getByLabel("Título", { exact: true }).fill("Lei 8.112");
    await block.getByRole("button", { name: "Adicionar bloco" }).click();
    await expect(page.getByText("Bloco adicionado.")).toBeVisible();

    await page.goto(examUrl);
    await expect(page.getByText("1 bloco ficou para trás.")).toBeVisible();
    await page.getByRole("link", { name: "Reorganizar" }).click();
    await page.waitForURL(/\/cronograma\/reorganizar/);
    // First visit compiles the route in dev mode.
    await expect(page.getByRole("heading", { name: "O que muda" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/1 bloco atrasado/)).toBeVisible();
    await shot("reorganizar");
    await page.getByRole("button", { name: /Aplicar/ }).click();
    await page.waitForURL(/aviso=cronograma-reorganizado/);
    // The previous "Hoje" stays hidden in the DOM (React Activity): count only what is visible.
    await expect(page.getByText("ficou para trás").filter({ visible: true })).toHaveCount(0);
  });

  // Stage 4 ---------------------------------------------------------------------------
  await step("cadastrar questão própria e errar", async () => {
    await page.goto(`${base}/questoes/nova`);
    await page.getByLabel("Enunciado", { exact: true }).fill("Qual comando SQL **remove linhas** de uma tabela?");
    const options = page.getByRole("group", { name: "Alternativas" });
    await options.getByLabel("A)", { exact: true }).fill("DROP");
    await options.getByLabel("B)", { exact: true }).fill("DELETE");
    await options.getByLabel("C)", { exact: true }).fill("ALTER");
    await page.getByLabel("Gabarito", { exact: true }).selectOption("B");
    await page.getByLabel("Matéria (opcional)", { exact: true }).fill("Banco de dados");
    await page.getByRole("button", { name: "Salvar questão" }).click();
    await page.waitForURL(/\/questoes\/[0-9a-f-]+\?aviso=questao-criada/);
    await page.waitForLoadState("networkidle"); // answering needs the hydrated page
    await page.getByText("DROP", { exact: true }).click();
    await page.getByRole("button", { name: "Responder" }).click();
    await expect(page.getByText("Você errou.")).toBeVisible();
    await expect(page.getByText("Gabarito: B.")).toBeVisible();
    await page.getByRole("button", { name: "Difícil" }).click();
    await expect(page.getByRole("button", { name: "Difícil" })).toHaveAttribute("aria-pressed", "true");
    await shot("questao");
  });

  await step("caderno de erros vira lista e a questão é refeita", async () => {
    await page.goto(`${base}/questoes/erros`);
    await expect(page.getByText("1 para refazer")).toBeVisible();
    await page.getByRole("button", { name: "Refazer em uma lista" }).click();
    await page.waitForURL(/\/questoes\/listas\/[0-9a-f-]+\?aviso=lista-criada/);
    await page.waitForLoadState("networkidle");
    await page.getByText("DELETE", { exact: true }).filter({ visible: true }).click();
    await page.getByRole("button", { name: "Responder" }).filter({ visible: true }).click();
    await expect(page.getByText("Você acertou!").filter({ visible: true })).toBeVisible();
    await page.goto(`${base}/questoes/erros`);
    await expect(page.getByText("Tudo refeito")).toBeVisible();
  });

  await step("aba do concurso: filtro, lista e bloco no cronograma", async () => {
    await page.goto(`${examUrl}/questoes`);
    await expect(page.getByRole("heading", { name: "1 questão" })).toBeVisible();
    await page.getByText("Criar uma lista com estas questões").filter({ visible: true }).click();
    await page.getByLabel("Nome da lista", { exact: true }).fill("Treino SQL");
    await page.getByRole("button", { name: "Criar lista" }).click();
    await page.waitForURL(/\/questoes\/listas\/[0-9a-f-]+\?aviso=lista-criada/);
    await page.getByText("Pôr no cronograma").filter({ visible: true }).click();
    await page.getByRole("button", { name: "Pôr no cronograma" }).click();
    await expect(page.getByText("Pronto: a lista está no cronograma.")).toBeVisible();
    await page.goto(examUrl);
    await expect(page.getByRole("link", { name: /Resolver 1 questão · Treino SQL/ })).toBeVisible();
    await shot("bloco-questoes");
  });

  const fixtures = new URL("../.fixtures/provas/", import.meta.url);
  const booklet = new URL("cns105-analista-judiciario-economia-t01.pdf", fixtures);
  const key = new URL("tjmt_servidor_gabarito_definitivo.pdf", fixtures);
  if (existsSync(booklet) && existsSync(key)) {
    await step("enviar prova, conferir, classificar e descartar", async () => {
      // The file input only reacts once the page is hydrated (first visit compiles the route in dev mode).
      await page.goto(`${base}/questoes/provas/nova`, { waitUntil: "networkidle" });
      await page.locator('input[type="file"]').nth(0).setInputFiles(booklet.pathname);
      await expect(page.getByText("cns105-analista-judiciario-economia-t01.pdf")).toBeVisible({ timeout: 30_000 });
      await page.locator('input[type="file"]').nth(1).setInputFiles(key.pathname);
      await expect(page.getByText("tjmt_servidor_gabarito_definitivo.pdf")).toBeVisible({ timeout: 30_000 });
      await page.getByLabel("Banca", { exact: true }).fill("FGV");
      await page.getByLabel("Ano", { exact: true }).fill("2024");
      await page.getByLabel("Órgão", { exact: true }).fill("TJ-MT");
      await page.getByLabel("Cargo", { exact: true }).fill("Analista Judiciário – Economia");
      await page.getByRole("button", { name: "Enviar e extrair" }).click();
      await page.waitForURL(/\/questoes\/provas\/[0-9a-f-]+\?aviso=prova-(extraida|repetida)/, { timeout: 60_000 });
      if (page.url().includes("prova-repetida")) return; // already in this bank: nothing to check
      await page.waitForLoadState("networkidle"); // the bulk form needs the hydrated page
      await expect(page.getByRole("heading", { name: "Questão 1", exact: true })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText("Gabarito: D").first()).toBeVisible();
      await expect(page.getByRole("combobox", { name: "Parte do gabarito" }).locator("option:checked")).toHaveText(/Economia - TIPO 1/);
      // Q1 says "sublinhado": the page crop is drawn in the browser from the PDF.
      await expect(page.getByRole("img", { name: "Figura da questão 1" })).toBeVisible({ timeout: 30_000 });
      await shot("conferencia");
      await page.getByLabel("Selecionar a questão 1", { exact: true }).check();
      const classify = page.locator("#classify-form");
      await classify.getByLabel("Matéria", { exact: true }).fill("Economia");
      await classify.getByRole("button", { name: "Classificar marcadas" }).click();
      await expect(page.getByText("1 questão classificada.")).toBeVisible({ timeout: 20_000 });
      // The list updates in place (no new render of every question) and the correction form mounts only on click.
      const q1 = page.getByRole("article", { name: "Questão 1", exact: true });
      await expect(q1.getByText("Economia", { exact: true })).toBeVisible();
      await expect(q1.getByLabel("Enunciado", { exact: true })).toHaveCount(0);
      await q1.getByRole("button", { name: "Editar a questão 1" }).click();
      await expect(q1.getByLabel("Enunciado", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Descartar esta prova" }).click();
      await page.getByRole("button", { name: "Descartar", exact: true }).click();
      await page.waitForURL(/aviso=prova-descartada/);
    });
  } else {
    console.log("• enviar prova … pulado (sem os PDFs em .fixtures/provas)");
  }

  await step("ranking mostra a temporada e deixa sair", async () => {
    await page.goto(`${base}/questoes/ranking`);
    await expect(page.getByText(/Termina em/)).toBeVisible();
    // The only question answered so far is one typed in by hand: it does not count (decision 0012).
    await expect(page.getByText(/Nada seu conta no ranking desta temporada/)).toBeVisible();
    await page.getByRole("button", { name: "Sair do ranking" }).click();
    await expect(page.getByRole("button", { name: "Voltar ao ranking" })).toBeVisible();
    await shot("ranking");
  });

  // Stage 6 ---------------------------------------------------------------------------
  await step("simulado em PDF: folha de respostas, finalizar e nota com desconto", async () => {
    await page.goto(`${examUrl}/simulados`);
    await shot("simulados-vazio");
    await page.goto(`${examUrl}/simulados/novo?modo=pdf`, { waitUntil: "networkidle" });
    await page.locator('input[type="file"]').setInputFiles(pdfPath);
    await expect(page.getByText(/smoke-.*\.pdf/)).toBeVisible();
    await page.getByLabel("Número de questões", { exact: true }).fill("3");
    await page.getByLabel("Formato", { exact: true }).selectOption("true_false");
    await page.getByLabel("Gabarito (opcional)", { exact: true }).fill("C E C");
    await page.getByRole("button", { name: "Criar folha de respostas" }).click();
    await page.waitForURL(/\/simulados\/[0-9a-f-]{36}/);
    await page.getByRole("button", { name: "Começar agora" }).click();
    const sheet = page.getByRole("region", { name: "Folha de respostas" }).or(page.getByLabel("Folha de respostas")).first();
    const tab = page.getByRole("tab", { name: "Folha" });
    if (width < 1024) await tab.click(); // phones: "Prova" and "Folha" tabs
    await expect(sheet).toBeVisible();
    // 1 right (C), 1 wrong (C for E), 1 blank: with "um errado anula um certo" the score is 0.
    await sheet.getByLabel("Certo").nth(0).check({ force: true });
    await sheet.getByLabel("Certo").nth(1).check({ force: true });
    await expect(page.getByText("Salvando…")).toHaveCount(0);
    await shot("simulado-folha");
    await page.getByRole("button", { name: "Finalizar" }).first().click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Finalizar" }).click();
    await expect(page.getByText(/de 3 pontos/)).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('dt:text-is("Certas") + dd').first()).toHaveText("1");
    await expect(page.locator('dt:text-is("Erradas") + dd').first()).toHaveText("1");
    await expect(page.locator("p", { hasText: /de 3 pontos/ }).first()).toHaveText(/^0\s*de 3 pontos/);
    await shot("simulado-resultado");
  });

  await step("discursiva: tema à mão, escrever, salvar sozinho e enviar", async () => {
    await page.goto(`${examUrl}/discursiva`);
    await shot("discursiva-vazia");
    await page.goto(`${examUrl}/discursiva/novo`, { waitUntil: "networkidle" });
    await page.getByLabel("Título", { exact: true }).fill("Controle externo");
    await page.locator("#editor-statement").fill("Disserte sobre o controle externo da administração pública.");
    await page.getByLabel("Máximo de linhas", { exact: true }).fill("30");
    await page.getByRole("button", { name: "Criar tema" }).click();
    await page.waitForURL(/\/discursiva\/[0-9a-f-]{36}/);
    await page.getByRole("button", { name: "Começar tentativa" }).click();
    await page.waitForURL(/\/discursiva\/tentativa\/[0-9a-f-]{36}/, { waitUntil: "networkidle" });
    await page.getByLabel("Seu texto").fill("O controle externo é exercido pelo Poder Legislativo com o auxílio do Tribunal de Contas.");
    await expect(page.getByRole("group", { name: "Andamento" }).getByText("Salvo")).toBeVisible({ timeout: 20_000 });
    await shot("discursiva-escrevendo");
    await page.getByRole("button", { name: "Enviar" }).first().click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Enviar" }).click();
    await expect(page.getByRole("heading", { name: "Tentativa enviada" })).toBeVisible();
    await expect(page.getByText(/Tribunal de Contas/)).toBeVisible();
    await shot("discursiva-enviada");
  });

  // Stage 7 ---------------------------------------------------------------------------
  await step("radar abre com filtros e fontes", async () => {
    await page.goto(`${base}/radar`);
    await expect(page.locator("#radar-results")).toBeVisible();
    await expect(page.getByLabel("Fontes do Radar").getByText("Catálogo do site")).toBeVisible();
    await shot("radar");
  });

  await step("sugerir o concurso para o catálogo e retirar", async () => {
    await page.goto(`${examUrl}/sobre`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Sugerir para o catálogo" }).click();
    await expect(page.getByText("Pedido enviado")).toBeVisible();
    await page.getByRole("button", { name: "Retirar o pedido" }).click();
    await expect(page.getByRole("button", { name: "Sugerir para o catálogo" })).toBeVisible();
  });

  await step("provas anteriores: pedido de ajuda abre o envio preenchido", async () => {
    await page.goto(`${examUrl}/questoes/provas`);
    await expect(page.getByRole("heading", { name: "Provas anteriores" })).toBeVisible();
    await shot("provas-anteriores");
    await page.getByRole("link", { name: "Enviar os arquivos" }).first().click();
    await page.waitForURL(/\/questoes\/provas\/nova\?.*banca/);
  });

  // Stage 8 ---------------------------------------------------------------------------
  await step("desempenho mostra o concurso com o que já foi feito", async () => {
    await page.goto(`${examUrl}/desempenho`);
    await expect(page.getByRole("heading", { name: "Desempenho" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Cobertura do edital" })).toBeVisible();
    await shot("desempenho");
  });

  await step("fórum do concurso explica que é só para o catálogo", async () => {
    await page.goto(`${examUrl}/forum`);
    await expect(page.getByText("Fórum só para concursos do catálogo")).toBeVisible();
  });

  await step("compartilhar material responde sem revelar contas", async () => {
    await page.goto(materialUrl, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /^Compartilhar/ }).first().click();
    await page.getByLabel("E-mail da conta do amigo").fill(`ninguem-${Date.now()}@example.com`);
    await page.locator("#compartilhar").getByRole("button", { name: "Compartilhar" }).click();
    await expect(page.getByText(/Se existir uma conta com esse e-mail/)).toBeVisible();
    await shot("compartilhar");
  });

  await step("avisos abre pelo sino", async () => {
    await page.goto(`${base}/inicio`);
    await page.getByRole("link", { name: /^Avisos/ }).filter({ visible: true }).first().click();
    await page.waitForURL(/\/avisos/);
    await expect(page.getByText("Nenhum aviso por enquanto")).toBeVisible();
    await shot("avisos");
  });

  await step("início mostra o concurso com contagem e o resumo do “Hoje”", async () => {
    await page.goto(`${base}/inicio`);
    await expect(page.getByRole("link", { name: "TRT Teste 2027" })).toBeVisible();
    await expect(page.getByText(/faltam \d+ dias/)).toBeVisible();
    await expect(page.getByText(/Hoje: Banco de dados · 1\/3 blocos/)).toBeVisible();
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
  // Where it stopped, to see what the page showed instead.
  if (failedPage) {
    const file = `${shots ?? ".screenshots"}/smoke-${width}-falha.png`;
    await failedPage.screenshot({ path: file, fullPage: true }).then(() => console.error(`Print da falha: ${file}`), () => {});
  }
} finally {
  await browser.close();
  await admin.from("prior_exams").delete().eq("uploaded_by", userId).eq("status", "review");
  for (const bucket of ["materials", "editais", "provas", "simulados"]) {
    const { data } = await admin.storage.from(bucket).list(userId, { limit: 1000 });
    if (data?.length) await admin.storage.from(bucket).remove(data.map((item) => `${userId}/${item.name}`));
  }
  await admin.from("exams").delete().eq("created_by", userId).eq("is_public", false);
  const removed = await admin.auth.admin.deleteUser(userId);
  if (removed.error) {
    console.log(`Conta temporária NÃO apagada (${email}): ${removed.error.message}`);
    failed = true;
  }
  await admin.from("bancas").delete().eq("name", "Banca Fumaça");
}
process.exit(failed ? 1 : 0);
