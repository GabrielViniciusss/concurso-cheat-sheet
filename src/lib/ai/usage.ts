import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiConfig } from "./config";
import { AiError } from "./errors";

async function currentMonth() {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("ai_month");
  if (error || !data) throw new AiError("unavailable", "ai_month failed");
  return data;
}

export type AiUsage = { used: number; limit: number; month: string; globalReached: boolean };

// Called with an id the caller already checked (requireUser); reads with the admin client because the global
// ledger is not readable by anyone else.
export async function usageOf(userId: string): Promise<AiUsage> {
  const admin = createAdminClient();
  const month = await currentMonth();
  const [mine, all] = await Promise.all([
    admin.from("ai_usage").select("input_tokens, output_tokens").eq("user_id", userId).eq("month", month).maybeSingle(),
    admin.from("ai_usage_global").select("input_tokens, output_tokens").eq("month", month).maybeSingle(),
  ]);
  if (mine.error || all.error) throw new AiError("unavailable", "usage read failed");
  const { userMonthlyTokens, globalMonthlyTokens } = aiConfig();
  const total = (row: { input_tokens: number; output_tokens: number } | null) =>
    row ? Number(row.input_tokens) + Number(row.output_tokens) : 0;
  return {
    used: total(mine.data),
    limit: userMonthlyTokens,
    month,
    globalReached: total(all.data) >= globalMonthlyTokens,
  };
}

export async function assertQuota(userId: string) {
  const usage = await usageOf(userId);
  if (usage.globalReached) throw new AiError("quota_global");
  if (usage.used >= usage.limit) throw new AiError("quota_user");
}

export async function recordUsage(userId: string, usage: { input: number; output: number }) {
  const admin = createAdminClient();
  const { error } = await admin.rpc("record_ai_usage", { p_user: userId, p_input: usage.input, p_output: usage.output });
  if (error) console.error("record_ai_usage failed", error.message);
}
