#!/usr/bin/env node
// Auth settings as code: URLs, email subjects and templates live in the repo and are
// pushed to the hosted project through the Supabase Management API.
// Usage: node scripts/supabase-auth.mjs            # show what differs (no secrets printed)
//        node scripts/supabase-auth.mjs --apply    # write the differences
// Needs SUPABASE_ACCESS_TOKEN (personal access token) in .env.local.
import { readFileSync } from "node:fs";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const SITE_URL = "https://concursos-cheatsheet.vercel.app";
const REDIRECT_URLS = [`${SITE_URL}/**`, "http://localhost:3100/**"];

const TEMPLATES = {
  confirmation: { file: "confirmacao.html", subject: "Confirme seu e-mail" },
  invite: { file: "convite.html", subject: "Você foi convidado para o Concursos Cheatsheet" },
  recovery: { file: "recuperacao.html", subject: "Crie uma nova senha" },
  email_change: { file: "troca-email.html", subject: "Confirme o novo e-mail" },
  magic_link: { file: "link-magico.html", subject: "Seu link de acesso" },
};

const token = process.env.SUPABASE_ACCESS_TOKEN;
const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!token || !projectUrl) {
  console.error("Defina SUPABASE_ACCESS_TOKEN e NEXT_PUBLIC_SUPABASE_URL no .env.local.");
  process.exit(1);
}
const ref = new URL(projectUrl).hostname.split(".")[0];
const endpoint = `https://api.supabase.com/v1/projects/${ref}/config/auth`;
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

const desired = { site_url: SITE_URL, uri_allow_list: REDIRECT_URLS.join(",") };
for (const [kind, { file, subject }] of Object.entries(TEMPLATES)) {
  desired[`mailer_subjects_${kind}`] = subject;
  desired[`mailer_templates_${kind}_content`] = readFileSync(`supabase/templates/${file}`, "utf8");
}

const response = await fetch(endpoint, { headers });
if (!response.ok) {
  console.error(`Falha ao ler a configuração: HTTP ${response.status}`);
  process.exit(1);
}
const current = await response.json();

const changes = {};
for (const [key, value] of Object.entries(desired)) {
  if ((current[key] ?? "") !== value) changes[key] = value;
}

const describe = (key, value) => (key.includes("_content") ? `${String(value ?? "").length} caracteres` : JSON.stringify(value ?? null));
console.log(`Projeto ${ref}: SMTP ${current.smtp_host ? `próprio (${current.smtp_host})` : "embutido"}, ` +
  `confirmação de e-mail ${current.mailer_autoconfirm ? "desligada" : "ligada"}, ` +
  `limite de e-mails/hora ${current.rate_limit_email_sent ?? "?"}`);

if (Object.keys(changes).length === 0) {
  console.log("Tudo igual ao repositório.");
  process.exit(0);
}
for (const key of Object.keys(changes)) {
  console.log(`- ${key}: ${describe(key, current[key])} -> ${describe(key, changes[key])}`);
}

if (!process.argv.includes("--apply")) {
  console.log("(só conferência: rode com --apply para gravar)");
  process.exit(0);
}

const patch = await fetch(endpoint, { method: "PATCH", headers, body: JSON.stringify(changes) });
if (!patch.ok) {
  console.error(`Falha ao gravar: HTTP ${patch.status} ${(await patch.text()).slice(0, 300)}`);
  process.exit(1);
}
console.log("Gravado.");
