import "server-only";
import { z } from "zod";
import { aiConfig } from "./config";
import { AiError } from "./errors";
import { gemini } from "./gemini";
import {
  ProviderHttpError,
  type AiTurn,
  type Effort,
  type JsonSchema,
  type Provider,
  type ProviderResult,
  type Tier,
  type ToolCall,
  type ToolSpec,
  type Grounding,
} from "./types";
import { assertQuota, recordUsage } from "./usage";

export { AiError, aiErrorMessage, AI_ERROR_MESSAGES } from "./errors";
export type { AiTurn, Grounding, Tier, ToolCall, ToolSpec, WebSource } from "./types";

// The Anthropic adapter is written when its key exists (decision 0008): AI_PROVIDER=anthropic until then reads
// as "not configured", and the site keeps working without AI.
const PROVIDERS: Record<string, Provider> = { gemini };

function provider() {
  const config = aiConfig();
  const p = PROVIDERS[config.provider];
  if (!p || !p.configured() || !config.models.heavy || !config.models.light) return null;
  return { provider: p, config };
}

export function aiAvailable() {
  return provider() !== null;
}

/** Web search on: provider able to search, and AI_WEB_SEARCH=on (it costs per query). */
export function webSearchAvailable() {
  const found = provider();
  return Boolean(found && found.config.webSearch && found.provider.webSearch);
}

export type WebSearchResult = { text: string; grounding: Grounding };

/**
 * One answer grounded on a web search, for the person who asked. With Gemini, the terms forbid storing the
 * grounded result in a database or changing it: show `text`, the sources and `grounding.suggestionsHtml` as they
 * are, and keep nothing.
 */
export async function webSearch(options: Omit<CallOptions, "tools" | "json" | "onText" | "webSearch">): Promise<WebSearchResult> {
  if (!webSearchAvailable()) throw new AiError("not_configured");
  const result = await callAi({ ...options, webSearch: true });
  return { text: result.text, grounding: result.grounding ?? { sources: [], queries: [], suggestionsHtml: null } };
}

export function aiProviderName() {
  return provider()?.provider.name ?? null;
}

export type CallOptions = {
  userId: string;
  tier: Tier;
  system?: string;
  turns: AiTurn[];
  tools?: ToolSpec[];
  json?: JsonSchema;
  maxOutputTokens?: number;
  effort?: Effort;
  // Time left for the whole call, retries and fallback included; stays below the route's maxDuration.
  budgetMs?: number;
  onText?: (delta: string) => void;
  webSearch?: boolean;
};

export type CallResult = ProviderResult & { model: string; provider: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function callAi(options: CallOptions): Promise<CallResult> {
  const found = provider();
  if (!found) throw new AiError("not_configured");
  const { provider: p, config } = found;
  await assertQuota(options.userId);

  // The heavy model of the free Gemini tier is often busy (503) or slow; the light one is the fallback.
  const models = [...new Set(options.tier === "heavy" ? [config.models.heavy, config.models.light] : [config.models.light])];
  const deadline = Date.now() + (options.budgetMs ?? 240_000);
  let streamed = false;
  let lastError: unknown = null;

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const remaining = deadline - Date.now();
      if (remaining < 5_000) break;
      const isLast = model === models.at(-1);
      const timeout = Math.min(remaining, isLast ? remaining : Math.max(remaining / 2, 30_000));
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);
      try {
        const request = {
          model,
          system: options.system,
          turns: options.turns,
          tools: options.tools,
          json: options.json,
          maxOutputTokens: options.maxOutputTokens ?? 8_192,
          effort: options.effort ?? (options.tier === "heavy" ? "medium" : "low"),
          signal: controller.signal,
          webSearch: options.webSearch,
        } as const;
        const onText = options.onText;
        const result =
          onText && p.stream
            ? await p.stream(request, (delta) => {
                streamed = true;
                onText(delta);
              })
            : await p.generate(request);
        // A web search is billed per query: each one weighs on the quota like a long answer.
        const searchTokens = (result.grounding?.queries.length ?? 0) * config.webSearchQueryTokens;
        await recordUsage(options.userId, { input: result.usage.input + searchTokens, output: result.usage.output });
        if (result.finish === "blocked") throw new AiError("blocked");
        return { ...result, model, provider: p.name };
      } catch (error) {
        if (error instanceof AiError) throw error;
        lastError = error;
        // Text already shown cannot be taken back: no silent retry after the stream started.
        if (streamed) throw new AiError("unavailable", "stream interrupted");
        if (error instanceof ProviderHttpError && error.retryable) {
          if (attempt === 0) await sleep(1_500);
          continue;
        }
        console.error(`AI call failed (${p.name} ${model})`, error instanceof Error ? error.message : error);
        throw new AiError("unavailable", error instanceof Error ? error.message : undefined);
      } finally {
        clearTimeout(timer);
      }
    }
  }
  console.error(`AI unavailable (${p.name})`, lastError instanceof Error ? lastError.message : lastError);
  throw new AiError("unavailable", lastError instanceof Error ? lastError.message : undefined);
}

// Limits make the provider's constrained decoding too big to serve (Gemini refuses a schema with many maxItems,
// minimum/maximum or patterns). The provider gets the shape; zod checks the limits on the answer.
const LIMIT_KEYS = new Set([
  "$schema",
  "maxItems",
  "minItems",
  "maxLength",
  "minLength",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "pattern",
  "format",
]);

function shapeOnly(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(shapeOnly);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (LIMIT_KEYS.has(key)) continue;
    out[key] = key === "properties" ? Object.fromEntries(Object.entries(value as object).map(([k, v]) => [k, shapeOnly(v)])) : shapeOnly(value);
  }
  return out;
}

export function jsonSchemaOf(schema: z.ZodType): JsonSchema {
  return shapeOnly(z.toJSONSchema(schema, { io: "output" })) as JsonSchema;
}

// A JSON answer checked against the zod schema; never trusted as is.
export async function generateJson<T>(
  schema: z.ZodType<T>,
  options: Omit<CallOptions, "json" | "tools" | "onText">,
): Promise<{ data: T; result: CallResult }> {
  const result = await callAi({ ...options, json: jsonSchemaOf(schema) });
  if (result.finish === "length") throw new AiError("invalid_output", "answer cut by the token limit");
  let parsed: unknown;
  try {
    parsed = JSON.parse(result.text);
  } catch {
    throw new AiError("invalid_output", "not JSON");
  }
  const checked = schema.safeParse(parsed);
  if (!checked.success) throw new AiError("invalid_output", checked.error.message.slice(0, 500));
  return { data: checked.data, result };
}

export type ToolRunner = (call: ToolCall) => Promise<unknown>;

// Model ↔ tools until it answers in text (or the round limit). Returns every new turn, to be saved as history.
export async function runWithTools(
  options: CallOptions & { runTool: ToolRunner; maxRounds?: number },
): Promise<{ turns: AiTurn[]; text: string }> {
  const added: AiTurn[] = [];
  const maxRounds = options.maxRounds ?? 4;
  // budgetMs covers all rounds: each call gets what is left.
  const deadline = Date.now() + (options.budgetMs ?? 240_000);
  for (let round = 0; round < maxRounds; round++) {
    const left = deadline - Date.now();
    if (left < 5_000) throw new AiError("unavailable");
    // Once little time is left, ask for the final answer without tools.
    const isLast = round === maxRounds - 1 || left < 40_000;
    const result = await callAi({
      ...options,
      budgetMs: left,
      turns: [...options.turns, ...added],
      tools: isLast ? undefined : options.tools,
    });
    added.push({ role: "assistant", text: result.text, toolCalls: result.toolCalls, raw: result.raw, provider: result.provider });
    if (!result.toolCalls.length) return { turns: added, text: result.text };
    const results = [];
    for (const call of result.toolCalls) {
      let output: unknown;
      try {
        output = await options.runTool(call);
      } catch (error) {
        output = { error: error instanceof Error ? error.message : "falhou" };
      }
      results.push({ id: call.id, name: call.name, output });
    }
    added.push({ role: "tool", results });
  }
  return { turns: added, text: "" };
}
