#!/usr/bin/env node
// Makes an existing account an administrator.
// Usage: npm run admin:grant -- pessoa@exemplo.com
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local", quiet: true });

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Uso: npm run admin:grant -- email@da.conta");
  process.exit(1);
}

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let page = 1;
let user;
while (!user) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
  if (error) throw error;
  user = data.users.find((u) => u.email?.toLowerCase() === email);
  if (data.users.length < 200) break;
  page += 1;
}

if (!user) {
  console.error("Nenhuma conta com esse e-mail. Crie a conta no site primeiro.");
  process.exit(1);
}

const { error } = await admin.from("profiles").update({ role: "admin" }).eq("id", user.id);
if (error) throw error;
console.log("Pronto: a conta agora é administradora.");
