import "server-only";
import { z } from "zod";

// PCI Concursos public MCP server (spec §4.2). Its terms of use (§4) forbid integrating it into a third-party site
// without written authorization: nothing here runs unless PCI_AUTHORIZED=on, set only after that authorization
// arrives (decision 0011). Shapes read from the live server on 2026-12-22 (tools/list); stateless JSON-RPC, the
// answer is JSON inside content[0].text.

const ENDPOINT = "https://mcp.pciconcursos.com.br/mcp";

export function pciEnabled() {
  return (process.env.PCI_AUTHORIZED ?? "").trim().toLowerCase() === "on";
}

const dates = z
  .object({
    inicio: z.string().nullish(),
    fim: z.string().nullish(),
    texto: z.string().nullish(),
    aberto: z.boolean().nullish(),
  })
  .partial();

export const pciConcurso = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  titulo: z.string(),
  cargos: z.array(z.string()).nullish(),
  vagas_salario: z.string().nullish(),
  formacao: z.string().nullish(),
  regiao: z.string().nullish(),
  uf: z.string().nullish(),
  datas: dates.nullish(),
  noticia: z.object({ link: z.string().nullish(), titulo: z.string().nullish() }).partial().nullish(),
});

export const pciProva = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  descricao: z.string(),
  orgao: z.string().nullish(),
  ano: z.union([z.string(), z.number()]).nullish(),
  organizadora: z.string().nullish(),
  link: z.string().nullish(),
});

export type PciConcurso = z.infer<typeof pciConcurso>;
export type PciProva = z.infer<typeof pciProva>;

const envelope = z.object({ data: z.array(z.unknown()).default([]), meta: z.record(z.string(), z.unknown()).optional() });

type ToolName = "listar_concursos" | "pesquisar_concursos" | "buscar_por_cargo" | "buscar_por_cidade" | "pesquisar_provas";

async function call(name: ToolName, args: Record<string, unknown>, signal?: AbortSignal): Promise<unknown[]> {
  if (!pciEnabled()) throw new Error("PCI source is disabled (no written authorization)");
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    signal: signal ?? AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`PCI ${name}: HTTP ${res.status}`);
  const raw = await res.text();
  // Either plain JSON or one SSE "data:" line.
  const body = JSON.parse(raw.trim().startsWith("{") ? raw : (raw.split("\n").find((l) => l.startsWith("data:")) ?? "").slice(5)) as {
    result?: { content?: { type: string; text?: string }[]; isError?: boolean };
    error?: { message?: string };
  };
  if (body.error || body.result?.isError) throw new Error(`PCI ${name}: ${body.error?.message ?? "tool error"}`);
  const text = body.result?.content?.find((c) => c.type === "text")?.text ?? "{}";
  return envelope.parse(JSON.parse(text)).data;
}

function parseAll<T>(schema: z.ZodType<T>, rows: unknown[]): T[] {
  return rows.flatMap((row) => {
    const parsed = schema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Open concursos, optionally by region ("nacional", "sudeste", ...). */
export async function listPciConcursos(region?: string): Promise<PciConcurso[]> {
  return parseAll(pciConcurso, await call("listar_concursos", region ? { regiao: region } : {}));
}

/** Prior exams matching a term (banca, órgão, cargo). The links are pages, never PDFs (robots.txt blocks /pdf/). */
export async function searchPciProvas(term: string): Promise<PciProva[]> {
  return parseAll(pciProva, await call("pesquisar_provas", { termo: term }));
}
