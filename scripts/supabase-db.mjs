#!/usr/bin/env node
// Runs `supabase <command> --db-url <url>` against the hosted project, building
// the URL from .env.local so the password never appears in code or shell history.
// Usage: node scripts/supabase-db.mjs db push
//        node scripts/supabase-db.mjs gen types --lang typescript
import { spawnSync } from "node:child_process";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const password = process.env.SUPABASE_DB_PASSWORD;
const host = process.env.SUPABASE_DB_POOLER_HOST || "aws-1-sa-east-1.pooler.supabase.com";

if (!projectUrl || !password) {
  console.error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_DB_PASSWORD no .env.local.");
  process.exit(1);
}

const ref = new URL(projectUrl).hostname.split(".")[0];
const dbUrl = `postgresql://postgres.${ref}:${encodeURIComponent(password)}@${host}:5432/postgres`;

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("Informe o comando, por exemplo: db push");
  process.exit(1);
}

const result = spawnSync("npx", ["supabase", ...args, `--remote=${dbUrl}`], {
  stdio: ["inherit", "inherit", "inherit"],
});
process.exit(result.status ?? 1);
