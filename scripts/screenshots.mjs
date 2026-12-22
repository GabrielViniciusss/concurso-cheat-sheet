#!/usr/bin/env node
// Screenshots of the running app at phone (390px) and desktop (1280px) widths,
// in light and dark themes, signed out and signed in with a throwaway account.
// Usage: node scripts/screenshots.mjs [--base http://localhost:3100] [--out .screenshots]
//        [--public /,/entrar] [--private /inicio,/conta] [--dark]
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local", quiet: true });

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const base = opt("base", "http://localhost:3100");
const out = opt("out", ".screenshots");
const publicRoutes = opt("public", "/,/entrar,/cadastrar,/recuperar-senha").split(",").filter(Boolean);
const privateRoutes = opt("private", "/inicio,/conta").split(",").filter(Boolean);
const themes = args.includes("--dark") ? ["light", "dark"] : ["light"];
const viewports = [
  { name: "celular", width: 390, height: 844 },
  { name: "computador", width: 1280, height: 800 },
];

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const slug = (route) => (route === "/" ? "home" : route.replace(/^\//, "").replace(/[/?=&]/g, "_"));
mkdirSync(out, { recursive: true });

const email = `tela-${randomUUID().slice(0, 8)}@example.com`;
const password = `Senha-${randomUUID()}`;
let userId;

const browser = await chromium.launch();
try {
  if (privateRoutes.length) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: "Maria Estudante" },
    });
    if (error) throw error;
    userId = data.user.id;
  }

  for (const theme of themes) {
    for (const vp of viewports) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        colorScheme: theme,
        locale: "pt-BR",
        timezoneId: "America/Recife",
      });
      const page = await context.newPage();
      const shot = async (route, prefix) => {
        await page.goto(base + route, { waitUntil: "networkidle" });
        const file = `${out}/${prefix}-${slug(route)}-${vp.name}-${theme}.png`;
        await page.screenshot({ path: file, fullPage: true });
        console.log(file);
      };

      for (const route of publicRoutes) await shot(route, "publica");

      if (privateRoutes.length) {
        await page.goto(`${base}/entrar`, { waitUntil: "networkidle" });
        await page.getByLabel("E-mail").fill(email);
        await page.getByLabel("Senha", { exact: true }).fill(password);
        await page.getByRole("button", { name: "Entrar" }).click();
        await page.waitForURL("**/inicio");
        for (const route of privateRoutes) await shot(route, "logada");
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  if (userId) {
    const removed = await admin.auth.admin.deleteUser(userId);
    if (removed.error) {
      console.error(`Conta temporária NÃO apagada: ${removed.error.message}`);
      process.exitCode = 1;
    }
  }
}
