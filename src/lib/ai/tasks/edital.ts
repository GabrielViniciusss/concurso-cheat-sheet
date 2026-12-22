import "server-only";
import { createHash } from "node:crypto";
import { generateJson } from "@/lib/ai";
import { AiError } from "@/lib/ai/errors";
import { readPdf } from "@/lib/questions/extract/pdf";
import type { PdfPage } from "@/lib/questions/extract/lines";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import {
  editalGeneralSchema,
  editalRoleSchema,
  roleKey,
  type EditalGeneral,
  type EditalJobState,
  type EditalRole,
} from "./edital-schemas";
import { EDITAL_SYSTEM, editalText, generalPrompt, rolePages, rolePrompt } from "./edital-prompts";

export const EDITAL_JOB = "edital_reading";
export class EditalError extends Error {}

async function download(path: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("editais").download(path);
  if (error || !data) throw new EditalError("O PDF do edital não foi encontrado. Envie o arquivo de novo.");
  return new Uint8Array(await data.arrayBuffer());
}

function sha256(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function cached(sha: string) {
  const { data } = await createAdminClient().from("edital_readings").select("pages, general, roles").eq("sha256", sha).maybeSingle();
  return data as { pages: number; general: EditalGeneral | null; roles: Record<string, EditalRole> } | null;
}

// Starts a reading of a PDF the caller uploaded (checked by the action). Nothing is spent here: the steps run
// one request each from the reading page.
export async function startEditalReading(path: string) {
  const bytes = await download(path);
  const sha = sha256(bytes);
  const pages = await readPdf(bytes.slice());
  const chars = pages.reduce((sum, page) => sum + page.items.reduce((n, item) => n + item.str.trim().length, 0), 0);
  if (chars < pages.length * 200) {
    throw new EditalError("Este PDF parece ser só imagem (digitalizado): ainda não dá para ler. Use a versão com texto ou preencha na mão.");
  }

  const supabase = await createClient();
  const existing = await supabase.from("exams").select("id").eq("edital_sha256", sha).eq("is_public", true).limit(1).maybeSingle();
  const hit = await cached(sha);
  const state: EditalJobState = {
    path,
    sha,
    pages: pages.length,
    phase: hit?.general ? "choose_role" : "general",
    ...(hit?.general ? { general: hit.general } : {}),
    ...(existing.data ? { existingExamId: existing.data.id } : {}),
  };
  const job = await supabase
    .from("ai_jobs")
    .insert({ kind: EDITAL_JOB, total_steps: 2, state: state as unknown as NonNullable<Json> })
    .select("id")
    .single();
  if (job.error) throw new EditalError("Não deu para começar a leitura. Tente de novo.");
  return job.data.id;
}

export async function getEditalJob(jobId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_jobs")
    .select("id, status, step, state, error, updated_at")
    .eq("id", jobId)
    .eq("kind", EDITAL_JOB)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    status: data.status,
    error: data.error,
    updatedAt: data.updated_at,
    state: data.state as unknown as EditalJobState,
  };
}

async function save(jobId: string, state: EditalJobState, extra: { status?: "done" | "failed"; error?: string | null } = {}) {
  const supabase = await createClient();
  const step = state.phase === "general" ? 0 : state.phase === "done" ? 2 : 1;
  await supabase
    .from("ai_jobs")
    .update({ state: state as unknown as NonNullable<Json>, step, status: extra.status ?? "running", error: extra.error ?? null })
    .eq("id", jobId);
}

async function readGeneral(userId: string, pages: PdfPage[]) {
  const { data, result } = await generateJson(editalGeneralSchema, {
    userId,
    tier: "heavy",
    effort: "low",
    maxOutputTokens: 16_384,
    system: EDITAL_SYSTEM,
    turns: [{ role: "user", text: generalPrompt(editalText(pages)) }],
  });
  return { data, model: result.model };
}

async function readRole(userId: string, pages: PdfPage[], role: EditalGeneral["roles"][number]) {
  const { data } = await generateJson(editalRoleSchema, {
    userId,
    tier: "heavy",
    effort: "low",
    maxOutputTokens: 32_768,
    system: EDITAL_SYSTEM,
    turns: [{ role: "user", text: rolePrompt(role.name, editalText(pages, rolePages(role, pages.length))) }],
  });
  return data;
}

const STEP_LOCK_MS = 290_000;

// Only one request runs a step: the claim succeeds only if nobody touched the job since it was read.
async function claim(job: NonNullable<Awaited<ReturnType<typeof getEditalJob>>>) {
  if (job.state.startedAt && Date.now() - job.state.startedAt < STEP_LOCK_MS) return false;
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_jobs")
    .update({ state: { ...job.state, startedAt: Date.now() } as unknown as NonNullable<Json> })
    .eq("id", job.id)
    .eq("updated_at", job.updatedAt)
    .select("id");
  return (data?.length ?? 0) > 0;
}

// One step per request: the reading page calls this until the phase is "choose_role" or "done". A step
// already running elsewhere answers `busy`, and the page asks again a bit later.
export async function advanceEditalJob(jobId: string, userId: string): Promise<EditalJobState & { busy?: boolean }> {
  const job = await getEditalJob(jobId);
  if (!job) throw new EditalError("Leitura não encontrada.");
  const state: EditalJobState = { ...job.state, startedAt: undefined };
  if (state.phase === "choose_role" || state.phase === "done") return state;
  if (!(await claim(job))) return { ...state, busy: true };

  try {
    const hit = await cached(state.sha);
    if (state.phase === "general") {
      let general = hit?.general ?? null;
      if (!general) {
        const pages = await readPdf((await download(state.path)).slice());
        const read = await readGeneral(userId, pages);
        general = read.data;
        await createAdminClient()
          .from("edital_readings")
          .upsert({ sha256: state.sha, pages: pages.length, general: general as unknown as NonNullable<Json>, model: read.model });
      }
      const next: EditalJobState = { ...state, general, phase: general.roles.length === 1 ? "role" : "choose_role", roleIndex: general.roles.length === 1 ? 0 : undefined };
      if (general.roles.length === 0) next.phase = "done";
      await save(jobId, next);
      return next;
    }

    // phase "role"
    const role = state.general?.roles[state.roleIndex ?? -1];
    if (!role) throw new EditalError("Escolha o cargo de novo.");
    const key = roleKey(role.name);
    let content = hit?.roles?.[key] ?? null;
    if (!content) {
      const pages = await readPdf((await download(state.path)).slice());
      content = await readRole(userId, pages, role);
      const admin = createAdminClient();
      const fresh = await cached(state.sha);
      await admin
        .from("edital_readings")
        .update({ roles: { ...(fresh?.roles ?? {}), [key]: content } as unknown as NonNullable<Json> })
        .eq("sha256", state.sha);
    }
    const next: EditalJobState = { ...state, role: content, phase: "done" };
    await save(jobId, next, { status: "done" });
    return next;
  } catch (error) {
    // AI errors keep the job running: the page shows the message and offers to try again.
    await save(jobId, state);
    if (error instanceof AiError || error instanceof EditalError) throw error;
    console.error("edital step failed", error);
    throw new EditalError("A leitura falhou nesta etapa. Tente de novo.");
  }
}

export async function chooseEditalRole(jobId: string, roleIndex: number) {
  const job = await getEditalJob(jobId);
  if (!job?.state.general?.roles[roleIndex]) throw new EditalError("Cargo não encontrado.");
  if (job.state.phase !== "choose_role" && job.state.phase !== "done") throw new EditalError("A leitura ainda não terminou.");
  const next: EditalJobState = { ...job.state, roleIndex, role: undefined, phase: "role" };
  await save(jobId, next);
  return next;
}
