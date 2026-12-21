import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabasePublicEnv, supabaseSecretKey } from "@/lib/env";
import type { Database } from "./database.types";

// Bypasses RLS. Use only for actions that already checked who the caller is.
export function createAdminClient() {
  const { url } = supabasePublicEnv();
  return createClient<Database>(url, supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
