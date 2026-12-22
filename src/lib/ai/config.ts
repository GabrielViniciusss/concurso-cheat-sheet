import type { Tier } from "./types";

const DEFAULT_USER_TOKENS = 2_000_000;
const DEFAULT_GLOBAL_TOKENS = 20_000_000;

function positiveInt(value: string | undefined, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export function aiConfig() {
  return {
    provider: (process.env.AI_PROVIDER ?? "").trim().toLowerCase(),
    models: {
      heavy: (process.env.AI_MODEL_HEAVY ?? "").trim(),
      light: (process.env.AI_MODEL_LIGHT ?? "").trim(),
    } satisfies Record<Tier, string>,
    // Tokens in + out per person and month, and for the whole site.
    userMonthlyTokens: positiveInt(process.env.AI_USER_MONTHLY_TOKENS, DEFAULT_USER_TOKENS),
    globalMonthlyTokens: positiveInt(process.env.AI_GLOBAL_MONTHLY_TOKENS, DEFAULT_GLOBAL_TOKENS),
    // Web search is billed per query by the provider: off unless asked for, and each query weighs on the quota.
    webSearch: (process.env.AI_WEB_SEARCH ?? "").trim().toLowerCase() === "on",
    webSearchQueryTokens: positiveInt(process.env.AI_WEB_SEARCH_QUERY_TOKENS, 25_000),
  };
}
