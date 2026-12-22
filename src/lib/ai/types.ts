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
};

export type Finish = "stop" | "length" | "blocked" | "other";

export type ProviderResult = {
  text: string;
  toolCalls: ToolCall[];
  raw: unknown;
  usage: { input: number; output: number };
  finish: Finish;
};

export type Provider = {
  name: string;
  configured(): boolean;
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
