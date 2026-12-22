import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { gemini } = await import("./gemini");

const base = { model: "m", maxOutputTokens: 100, effort: "low" as const, signal: new AbortController().signal };

function mockFetch(response: unknown, status = 200) {
  const fn = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify(response), { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe("gemini adapter", () => {
  it("sends system, JSON schema, tools and replays its own turns unchanged", async () => {
    const fetch = mockFetch({ candidates: [{ content: { role: "model", parts: [{ text: "{}" }] }, finishReason: "STOP" }] });
    const raw = { role: "model", parts: [{ functionCall: { name: "t", args: {}, id: "c1" }, thoughtSignature: "sig" }] };
    await gemini.generate({
      ...base,
      system: "sys",
      json: { type: "object" },
      tools: [{ name: "t", description: "d", parameters: { type: "object" } }],
      turns: [
        { role: "user", text: "oi" },
        { role: "assistant", text: "", toolCalls: [{ id: "c1", name: "t", args: {} }], raw, provider: "gemini" },
        { role: "tool", results: [{ id: "c1", name: "t", output: "ok" }] },
      ],
    });
    const body = JSON.parse(String(fetch.mock.calls[0][1].body));
    expect(body.systemInstruction).toEqual({ parts: [{ text: "sys" }] });
    expect(body.generationConfig).toMatchObject({
      responseMimeType: "application/json",
      responseJsonSchema: { type: "object" },
      thinkingConfig: { thinkingLevel: "LOW" },
    });
    expect(body.tools[0].functionDeclarations[0]).toEqual({ name: "t", description: "d", parametersJsonSchema: { type: "object" } });
    expect(body.contents[1]).toEqual(raw);
    expect(body.contents[2]).toEqual({
      role: "user",
      parts: [{ functionResponse: { name: "t", id: "c1", response: { result: "ok" } } }],
    });
  });

  it("rebuilds a turn that came from another provider", async () => {
    const fetch = mockFetch({ candidates: [{ content: { role: "model", parts: [] } }] });
    await gemini.generate({
      ...base,
      turns: [{ role: "assistant", text: "olá", toolCalls: [{ id: "x", name: "t", args: { a: 1 } }], raw: { other: true }, provider: "anthropic" }],
    });
    const body = JSON.parse(String(fetch.mock.calls[0][1].body));
    expect(body.contents[0]).toEqual({
      role: "model",
      parts: [{ text: "olá" }, { functionCall: { name: "t", args: { a: 1 }, id: "x" } }],
    });
  });

  it("reads text without thoughts, tool calls, usage and why it stopped", async () => {
    mockFetch({
      candidates: [
        {
          content: { role: "model", parts: [{ text: "pensando", thought: true }, { text: "resposta" }, { functionCall: { name: "t", args: { q: 1 } } }] },
          finishReason: "MAX_TOKENS",
        },
      ],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 7 },
    });
    const result = await gemini.generate({ ...base, turns: [{ role: "user", text: "oi" }] });
    expect(result.text).toBe("resposta");
    expect(result.toolCalls).toEqual([{ id: "call_1", name: "t", args: { q: 1 } }]);
    expect(result.usage).toEqual({ input: 10, output: 12 });
    expect(result.finish).toBe("length");
  });

  it("marks blocked prompts and answers", async () => {
    mockFetch({ promptFeedback: { blockReason: "SAFETY" } });
    expect((await gemini.generate({ ...base, turns: [] })).finish).toBe("blocked");
    mockFetch({ candidates: [{ content: { role: "model", parts: [] }, finishReason: "RECITATION" }] });
    expect((await gemini.generate({ ...base, turns: [] })).finish).toBe("blocked");
  });

  it("turns HTTP errors into retryable or final errors", async () => {
    mockFetch({ error: { message: "high demand" } }, 503);
    await expect(gemini.generate({ ...base, turns: [] })).rejects.toMatchObject({ status: 503, retryable: true });
    mockFetch({ error: { message: "bad" } }, 400);
    await expect(gemini.generate({ ...base, turns: [] })).rejects.toMatchObject({ status: 400, retryable: false });
  });

  it("streams text as it arrives and keeps every part for the replay", async () => {
    const sse =
      'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"um "}]}}]}\n\n' +
      'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"dois","thoughtSignature":"s"}]},"finishReason":"STOP"}],"usageMetadata":{"promptTokenCount":3,"candidatesTokenCount":2}}\n\n';
    vi.stubGlobal("fetch", vi.fn(async () => new Response(sse, { status: 200 })));
    const deltas: string[] = [];
    const result = await gemini.stream!({ ...base, turns: [] }, (d) => deltas.push(d));
    expect(deltas).toEqual(["um ", "dois"]);
    expect(result.text).toBe("um dois");
    expect(result.usage).toEqual({ input: 3, output: 2 });
    expect((result.raw as { parts: unknown[] }).parts).toHaveLength(2);
  });
});
