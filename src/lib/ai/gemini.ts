import "server-only";
import { ProviderHttpError, type AiTurn, type Finish, type Provider, type ProviderRequest, type ProviderResult, type ToolCall } from "./types";

// Gemini API over REST (generateContent). Shapes checked against the live API on 2026-12-21: systemInstruction,
// generationConfig.responseJsonSchema, thinkingConfig.thinkingLevel, tools[].functionDeclarations with
// parametersJsonSchema, functionResponse parts in a user turn, and streamGenerateContent?alt=sse.

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

type Part = {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: { name: string; args?: Record<string, unknown>; id?: string };
  functionResponse?: unknown;
};
type Content = { role: "user" | "model"; parts: Part[] };
type GroundingMetadata = {
  webSearchQueries?: string[];
  groundingChunks?: { web?: { uri?: string; title?: string } }[];
  searchEntryPoint?: { renderedContent?: string };
};
type Response = {
  candidates?: { content?: Content; finishReason?: string; groundingMetadata?: GroundingMetadata }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: {
    promptTokenCount?: number;
    toolUsePromptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
  error?: { message?: string };
};

const BLOCKED = new Set(["SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "IMAGE_SAFETY"]);

function contents(turns: AiTurn[]): Content[] {
  return turns.map((turn) => {
    if (turn.role === "user") return { role: "user", parts: [{ text: turn.text }] };
    if (turn.role === "tool") {
      return {
        role: "user",
        parts: turn.results.map((r) => ({ functionResponse: { name: r.name, id: r.id, response: { result: r.output } } })),
      };
    }
    if (turn.provider === "gemini" && turn.raw && typeof turn.raw === "object") return turn.raw as Content;
    const parts: Part[] = [];
    if (turn.text) parts.push({ text: turn.text });
    for (const call of turn.toolCalls) parts.push({ functionCall: { name: call.name, args: call.args, id: call.id } });
    return { role: "model", parts: parts.length ? parts : [{ text: "" }] };
  });
}

function body(request: ProviderRequest) {
  return {
    ...(request.system ? { systemInstruction: { parts: [{ text: request.system }] } } : {}),
    contents: contents(request.turns),
    // Grounding with Google Search (docs read 2026-12-22): the built-in tool, alone; its terms forbid keeping the
    // grounded results in a database and ask that the Search Suggestions be shown with them.
    ...(request.webSearch
      ? { tools: [{ google_search: {} }] }
      : request.tools?.length
      ? {
          tools: [
            {
              functionDeclarations: request.tools.map((t) => ({
                name: t.name,
                description: t.description,
                parametersJsonSchema: t.parameters,
              })),
            },
          ],
          toolConfig: { functionCallingConfig: { mode: "AUTO" } },
        }
      : {}),
    generationConfig: {
      maxOutputTokens: request.maxOutputTokens,
      thinkingConfig: { thinkingLevel: request.effort.toUpperCase() },
      ...(request.json ? { responseMimeType: "application/json", responseJsonSchema: request.json } : {}),
    },
  };
}

function finishOf(response: Response): Finish {
  if (response.promptFeedback?.blockReason) return "blocked";
  const reason = response.candidates?.[0]?.finishReason;
  if (!reason || reason === "STOP") return "stop";
  if (reason === "MAX_TOKENS") return "length";
  return BLOCKED.has(reason) ? "blocked" : "other";
}

function groundingOf(response: Response) {
  const meta = response.candidates?.[0]?.groundingMetadata;
  if (!meta) return undefined;
  const sources = (meta.groundingChunks ?? [])
    .map((chunk) => ({ title: chunk.web?.title ?? "", url: chunk.web?.uri ?? "" }))
    .filter((s) => /^https?:\/\//.test(s.url));
  return { sources, queries: meta.webSearchQueries ?? [], suggestionsHtml: meta.searchEntryPoint?.renderedContent ?? null };
}

function usageOf(response: Response) {
  const u = response.usageMetadata ?? {};
  return {
    input: (u.promptTokenCount ?? 0) + (u.toolUsePromptTokenCount ?? 0),
    output: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
  };
}

function collect(parts: Part[]) {
  let text = "";
  const toolCalls: ToolCall[] = [];
  for (const part of parts) {
    if (part.functionCall) {
      toolCalls.push({
        id: part.functionCall.id ?? `call_${toolCalls.length + 1}`,
        name: part.functionCall.name,
        args: part.functionCall.args ?? {},
      });
    } else if (part.text && !part.thought) {
      text += part.text;
    }
  }
  return { text, toolCalls };
}

async function post(url: string, request: ProviderRequest) {
  const key = process.env.GEMINI_API_KEY ?? "";
  let res: globalThis.Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify(body(request)),
      signal: request.signal,
    });
  } catch (error) {
    throw new ProviderHttpError(0, error instanceof Error ? error.message : "network error");
  }
  if (!res.ok) {
    const detail = ((await res.json().catch(() => ({}))) as Response).error?.message ?? res.statusText;
    throw new ProviderHttpError(res.status, detail);
  }
  return res;
}

export const gemini: Provider = {
  name: "gemini",

  webSearch: true,

  configured() {
    return Boolean(process.env.GEMINI_API_KEY);
  },

  async generate(request): Promise<ProviderResult> {
    const res = await post(`${BASE}/${encodeURIComponent(request.model)}:generateContent`, request);
    const json = (await res.json()) as Response;
    const content = json.candidates?.[0]?.content ?? { role: "model", parts: [] };
    return { ...collect(content.parts ?? []), raw: content, usage: usageOf(json), finish: finishOf(json), grounding: groundingOf(json) };
  },

  async stream(request, onText): Promise<ProviderResult> {
    const res = await post(`${BASE}/${encodeURIComponent(request.model)}:streamGenerateContent?alt=sse`, request);
    if (!res.body) throw new ProviderHttpError(0, "empty stream");
    const parts: Part[] = [];
    let last: Response = {};
    const decoder = new TextDecoder();
    let buffer = "";
    const handle = (line: string) => {
      if (!line.startsWith("data:")) return;
      const chunk = JSON.parse(line.slice(5).trim()) as Response;
      last = { ...chunk, usageMetadata: chunk.usageMetadata ?? last.usageMetadata };
      for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
        parts.push(part);
        if (part.text && !part.thought && !part.functionCall) onText(part.text);
      }
    };
    try {
      for await (const bytes of res.body as unknown as AsyncIterable<Uint8Array>) {
        buffer += decoder.decode(bytes, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          handle(buffer.slice(0, nl).trim());
          buffer = buffer.slice(nl + 1);
        }
      }
      handle(buffer.trim());
    } catch (error) {
      throw new ProviderHttpError(0, error instanceof Error ? error.message : "stream error");
    }
    return {
      ...collect(parts),
      raw: { role: "model", parts } satisfies Content,
      usage: usageOf(last),
      finish: finishOf(last),
    };
  },
};
