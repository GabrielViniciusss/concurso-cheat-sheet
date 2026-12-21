import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { siteConfig } from "@/config/site";
import { SIGN_IN_PATH } from "./routes";

export type CurrentUser = {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
  isAdmin: boolean;
};

// One lookup per request, verified against the JWT signing keys (getClaims),
// never trusted from the cookie alone.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, timezone, role")
    .eq("id", claims.sub)
    .maybeSingle();

  const email = typeof claims.email === "string" ? claims.email : "";
  return {
    id: claims.sub,
    email,
    displayName: profile?.display_name ?? (email.split("@")[0] || "Estudante"),
    timezone: profile?.timezone ?? siteConfig.defaultTimezone,
    isAdmin: profile?.role === "admin",
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user;
}
