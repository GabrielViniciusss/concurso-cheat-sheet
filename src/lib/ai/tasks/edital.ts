import "server-only";
import { createHash } from "node:crypto";
import { generateJson } from "@/lib/ai";
import { AiError } from "@/lib/ai/errors";
import { insertJob, updateJob } from "@/lib/ai/jobs";
import { readPdf } from "@/lib/questions/extract/pdf";
import type { PdfPage } from "@/lib/questions/extract/lines";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import {
  editalGeneralSchema,
  editalRoleSchema,
  extraRoles,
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
  if (error || !data) throw new EditalError(NOT_FOUND);
  return new Uint8Array(await data.arrayBuffer());
}

function sha256(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

const NOT_FOUND = "O PDF do edital não foi encontrado. Envie o arquivo de novo.";

// The shared cache is keyed by the SHA of the bytes read in this step, never by a value from the job: a reading is
// only ever stored under the file it came from. The file must be in the caller's folder and unchanged since the start.
async function readOwnPdf(userId: string, state: EditalJobState) {
  if (!state.path.startsWith(`${userId}/`)) throw new EditalError(NOT_FOUND);
  const bytes = await download(state.path);
  const sha = sha256(bytes);
  if (sha !== state.sha) throw new EditalError("O PDF do edital mudou depois que a leitura começou. Envie o arquivo de novo.");
  return { sha, pages: await readPdf(bytes.slice()) };
}

async function cached(sha: string) {
  const { data } = await createAdminClient().from("edital_readings").select("pages, general, roles").eq("sha256", sha).maybeSingle();
  return data as { pages: number; general: EditalGeneral | null; roles: Record<string, EditalRole> } | null;
}

// Starts a reading of a PDF the caller uploaded (checked by the action). Nothing is spent here: the steps run
// one request each from the reading page. `targetId` ties the reading to a retificação (exam_edital_versions.id);
// then the catalog is not searched for the same file. `alsoRoles` (retificação): the concurso's other cargos, read
// after the chosen one when the new PDF lists them under the same name.
export async function startEditalReading(userId: string, path: string, options: { targetId?: string; alsoRoles?: string[] } = {}) {
  if (!path.startsWith(`${userId}/`)) throw new EditalError(NOT_FOUND);
  const bytes = await download(path);
  const sha = sha256(bytes);
  const pages = await readPdf(bytes.slice());
  const chars = pages.reduce((sum, page) => sum + page.items.reduce((n, item) => n + item.str.trim().length, 0), 0);
  if (chars < pages.length * 200) {
    throw new EditalError("Este PDF parece ser só imagem (digitalizado): ainda não dá para ler. Use a versão com texto ou preencha na mão.");
  }

  const supabase = await createClient();
  const existing = options.targetId
    ? { data: null }
    : await supabase.from("exams").select("id").eq("edital_sha256", sha).eq("is_public", true).limit(1).maybeSingle();
  const hit = await cached(sha);
  const state: EditalJobState = {
    path,
    sha,
    pages: pages.length,
    phase: hit?.general ? "choose_role" : "general",
    ...(hit?.general ? { general: hit.general } : {}),
    ...(existing.data ? { existingExamId: existing.data.id } : {}),
  };
  const wanted = [...new Set((options.alsoRoles ?? []).map(roleKey).filter(Boolean))];
  if (wanted.length > 0) state.wanted = wanted;
  const job = await insertJob(userId, { kind: EDITAL_JOB, targetId: options.targetId, totalSteps: 2, state });
  if (!job) throw new EditalError("Não deu para começar a leitura. Tente de novo.");
  return job.id;
}

export async function getEditalJob(jobId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_jobs")
    .select("id, status, step, state, error, updated_at, target_id")
    .eq("id", jobId)
    .eq("kind", EDITAL_JOB)
    .maybeSingle();
  return toEditalJob(data);
}

/** The caller's latest reading tied to a retificação, if any. */
export async function getEditalJobFor(targetId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_jobs")
    .select("id, status, step, state, error, updated_at, target_id")
    .eq("target_id", targetId)
    .eq("kind", EDITAL_JOB)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return toEditalJob(data);
}

type JobRow = { id: string; status: string; error: string | null; updated_at: string; state: unknown; target_id: string | null };

function toEditalJob(data: JobRow | null) {
  if (!data) return null;
  return {
    id: data.id,
    status: data.status,
    error: data.error,
    updatedAt: data.updated_at,
    targetId: data.target_id,
    state: data.state as unknown as EditalJobState,
  };
}

async function save(userId: string, jobId: string, state: EditalJobState, extra: { status?: "done" | "failed"; error?: string | null } = {}) {
  const step = state.phase === "general" ? 0 : state.phase === "done" ? 2 : 1;
  await updateJob(userId, jobId, { state, step, status: extra.status ?? "running", error: extra.error ?? null });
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
async function claim(userId: string, job: NonNullable<Awaited<ReturnType<typeof getEditalJob>>>) {
  if (job.state.startedAt && Date.now() - job.state.startedAt < STEP_LOCK_MS) return false;
  return updateJob(userId, job.id, { state: { ...job.state, startedAt: Date.now() } }, { ifUpdatedAt: job.updatedAt });
}

// One step per request: the reading page calls this until the phase is "choose_role" or "done". A step
// already running elsewhere answers `busy`, and the page asks again a bit later.
export async function advanceEditalJob(jobId: string, userId: string): Promise<EditalJobState & { busy?: boolean }> {
  const job = await getEditalJob(jobId);
  if (!job) throw new EditalError("Leitura não encontrada.");
  const state: EditalJobState = { ...job.state, startedAt: undefined };
  if (state.phase === "choose_role" || state.phase === "done") return state;
  if (!(await claim(userId, job))) return { ...state, busy: true };

  try {
    const hit = await cached(state.sha);
    if (state.phase === "general") {
      let general = hit?.general ?? null;
      if (!general) {
        const file = await readOwnPdf(userId, state);
        const read = await readGeneral(userId, file.pages);
        general = read.data;
        await createAdminClient()
          .from("edital_readings")
          .upsert({ sha256: file.sha, pages: file.pages.length, general: general as unknown as NonNullable<Json>, model: read.model });
      }
      const next: EditalJobState = { ...state, general, phase: general.roles.length === 1 ? "role" : "choose_role", roleIndex: general.roles.length === 1 ? 0 : undefined };
      if (general.roles.length === 0) next.phase = "done";
      await save(userId, jobId, next);
      return next;
    }

    // phase "role": the chosen cargo first, then (retificação) one other cargo per step.
    const role = state.general?.roles[state.roleIndex ?? -1];
    if (!role) throw new EditalError("Escolha o cargo de novo.");
    let next: EditalJobState;
    if (!state.role) {
      next = { ...state, role: await roleContent(userId, state, hit, role) };
    } else {
      const extra = extraRoles(state).find((r) => r.status === "pending");
      if (!extra) next = state;
      else {
        try {
          const content = await roleContent(userId, state, hit, state.general!.roles[extra.index]);
          next = { ...state, extra: { ...state.extra, [extra.key]: content } };
        } catch (error) {
          // Out of quota: the cargos read so far still make a proposal; the rest are adjusted by hand.
          if (!(error instanceof AiError) || (error.code !== "quota_user" && error.code !== "quota_global")) throw error;
          const pending = extraRoles(state).filter((r) => r.status === "pending").map((r) => r.key);
          next = { ...state, unread: [...(state.unread ?? []), ...pending] };
        }
      }
    }
    const finished = extraRoles(next).every((r) => r.status !== "pending");
    next = { ...next, phase: finished ? "done" : "role" };
    await save(userId, jobId, next, finished ? { status: "done" } : {});
    return next;
  } catch (error) {
    // AI errors keep the job running: the page shows the message and offers to try again.
    await save(userId, jobId, state);
    if (error instanceof AiError || error instanceof EditalError) throw error;
    console.error("edital step failed", error);
    throw new EditalError("A leitura falhou nesta etapa. Tente de novo.");
  }
}

// A cargo's content: from the shared cache of this file, else read now (and cached if the file's reading lists it).
async function roleContent(userId: string, state: EditalJobState, hit: Awaited<ReturnType<typeof cached>>, role: EditalGeneral["roles"][number]) {
  const key = roleKey(role.name);
  const known = hit?.roles?.[key];
  if (known) return known;
  const file = await readOwnPdf(userId, state);
  const content = await readRole(userId, file.pages, role);
  // Only a role the cached reading of this very file lists; a reading kept only in the job is not shared.
  const fresh = await cached(file.sha);
  if (fresh?.general?.roles.some((r) => roleKey(r.name) === key)) {
    await createAdminClient()
      .from("edital_readings")
      .update({ roles: { ...fresh.roles, [key]: content } as unknown as NonNullable<Json> })
      .eq("sha256", file.sha);
  }
  return content;
}

export async function chooseEditalRole(userId: string, jobId: string, roleIndex: number) {
  const job = await getEditalJob(jobId);
  if (!job?.state.general?.roles[roleIndex]) throw new EditalError("Cargo não encontrado.");
  if (job.state.phase !== "choose_role" && job.state.phase !== "done") throw new EditalError("A leitura ainda não terminou.");
  const next: EditalJobState = { ...job.state, roleIndex, role: undefined, unread: undefined, phase: "role" };
  await save(userId, jobId, next);
  return next;
}
