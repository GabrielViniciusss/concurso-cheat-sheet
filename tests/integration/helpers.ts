import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = () => process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

export function adminClient(): SupabaseClient<Database> {
  return createClient<Database>(url(), process.env.SUPABASE_SECRET_KEY!, noSession);
}

export function anonClient(): SupabaseClient<Database> {
  return createClient<Database>(url(), publishableKey(), noSession);
}

export type TestUser = { id: string; email: string; password: string; client: SupabaseClient<Database> };

// example.com addresses never receive mail; email_confirm skips the email.
export async function createTestUser(label: string): Promise<TestUser> {
  const email = `teste-${label}-${randomUUID().slice(0, 8)}@example.com`;
  const password = `Senha-${randomUUID()}`;
  const { data, error } = await adminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: `Teste ${label.toUpperCase()}` },
  });
  if (error || !data.user) throw error ?? new Error("createUser returned no user");

  const client = anonClient();
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id: data.user.id, email, password, client };
}

// Mirrors account deletion: files first (Storage does not cascade), then the user.
export async function deleteTestUser(user: TestUser | undefined): Promise<void> {
  if (!user) return;
  const admin = adminClient();
  // Tests own every prior exam they upload, published or not: remove them all.
  await admin.from("prior_exams").delete().eq("uploaded_by", user.id);
  for (const bucket of ["materials", "editais", "provas", "simulados"]) {
    const { data } = await admin.storage.from(bucket).list(user.id, { limit: 1000 });
    const paths = (data ?? []).map((item) => `${user.id}/${item.name}`);
    if (paths.length > 0) await admin.storage.from(bucket).remove(paths);
  }
  await admin.from("exams").delete().eq("created_by", user.id).eq("is_public", false);
  const removed = await admin.auth.admin.deleteUser(user.id);
  // A failed account deletion is a bug in the schema (a trigger or foreign key), not noise.
  if (removed.error) throw new Error(`Could not delete test user: ${removed.error.message}`);
}
