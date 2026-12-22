// Provider-neutral shapes. Nothing outside src/lib/ai/ knows which provider answers.

export type Tier = "heavy" | "light";
export type Effort = "low" | "medium" | "high";
export type JsonSchema = Record<string, unknown>;

export type ToolCall = { id: string; name: string; args: Record<string, unknown> };

export type AiTurn =
  | { role: "user"; text: string }
  // `raw` is the provider's own message, replayed unchanged to the same provider (Gemini needs its thought
  // signatures back); another provider rebuilds the turn from text and toolCalls.
  | { role: "assistant"; text: string; toolCalls: ToolCall[]; raw?: unknown; provider?: string }
  | { role: "tool"; results: { id: string; name: string; output: unknown }[] };

export type ToolSpec = { name: string; description: string; parameters: JsonSchema };

export type ProviderRequest = {
  model: string;
  system?: string;
  turns: AiTurn[];
  json?: JsonSchema;
  tools?: ToolSpec[];
  maxOutputTokens: number;
  effort: Effort;
  signal: AbortSignal;
  /** The provider's own web search (only with a provider whose `webSearch` is true). */
  webSearch?: boolean;
};

export type WebSource = { title: string; url: string };

/** What a web search grounded the answer on. `suggestionsHtml` is the provider's widget that must be shown with it. */
export type Grounding = { sources: WebSource[]; queries: string[]; suggestionsHtml: string | null };

export type Finish = "stop" | "length" | "blocked" | "other";

export type ProviderResult = {
  text: string;
  toolCalls: ToolCall[];
  raw: unknown;
  usage: { input: number; output: number };
  finish: Finish;
  grounding?: Grounding;
};

export type Provider = {
  name: string;
  configured(): boolean;
  /** Can search the web inside a call (request.webSearch). */
  webSearch?: boolean;
  generate(request: ProviderRequest): Promise<ProviderResult>;
  stream?(request: ProviderRequest, onText: (delta: string) => void): Promise<ProviderResult>;
};

export class ProviderHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
  get retryable() {
    return this.status === 429 || this.status === 500 || this.status === 503 || this.status === 504 || this.status === 0;
  }
}
