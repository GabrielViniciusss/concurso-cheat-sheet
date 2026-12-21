import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { supabasePublicEnv } from "@/lib/env";
import type { Database } from "./database.types";

// Create one per request: the client carries that request's cookies.
export async function createClient() {
  const cookieStore = await cookies();
  // supabase-js reads the clock (token expiry); tell Cache Components it's request-time work.
  await io();
  const { url, publishableKey } = supabasePublicEnv();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Components can't set cookies; the proxy refreshes the session.
        }
      },
    },
  });
}
