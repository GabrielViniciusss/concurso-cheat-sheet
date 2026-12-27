"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { aiAvailable } from "@/lib/ai";
import { EditalError, chooseEditalRole, getEditalJobFor, startEditalReading } from "@/lib/ai/tasks/edital";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, type FormState } from "@/lib/auth/schemas";
import { requireUser } from "@/lib/auth/session";
import { sha256Hex } from "@/lib/exams/edital-hash";
import { getMyExam, type MyExam } from "@/lib/exams/queries";
import { diffSnapshots, proposeAll, readingsFromEdital, readSnapshot } from "@/lib/exams/retification";
import { applyProposals, cancelDraft, createDraft, getDraft, loadSnapshot, publishDraft, type EditalDraft } from "@/lib/exams/retification-server";
import { ownUploadedPdf, removeFile } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";

const NOT_ALLOWED = "Só quem pode editar este concurso registra uma retificação.";
const NO_DRAFT = "Esta retificação não está mais em andamento. Abra a página de novo.";

const noteSchema = z
  .string()
  .trim()
  .max(2000, "Use até 2000 caracteres.")
  .transform((value) => (value === "" ? null : value));

const startSchema = z.object({
  editalPath: z.string().trim().min(1, "Envie o PDF da retificação."),
  note: noteSchema,
});

const pageOf = (userExamId: string) => `/concursos/${userExamId}/edital/retificacao`;

/** The concurso's other cargos, read by the AI too when the person ticked "ler os outros cargos". */
function otherRoles(formData: FormData, myExam: MyExam, roles: { id: string; name: string }[]) {
  return formData.get("allRoles") === "on" ? roles.filter((r) => r.id !== myExam.role.id).map((r) => r.name) : [];
}

async function editableExam(userExamId: string): Promise<MyExam | null> {
  const myExam = await getMyExam(userExamId);
  return myExam?.exam.canEdit ? myExam : null;
}

async function currentDraft(myExam: MyExam, versionId: string) {
  const supabase = await createClient();
  const draft = await getDraft(supabase, myExam.exam.id);
  return { supabase, draft: draft?.id === versionId ? draft : null };
}

export async function startRetification(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const myExam = await editableExam(userExamId);
  if (!myExam) return { error: NOT_ALLOWED };

  const parsed = startSchema.safeParse({ editalPath: formData.get("editalPath") ?? "", note: formData.get("note") ?? "" });
  const values = { note: formData.get("note")?.toString() ?? "" };
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const { editalPath, note } = parsed.data;
  if (!(await ownUploadedPdf("editais", user.id, editalPath))) {
    return { fieldErrors: { editalPath: ["O PDF não foi encontrado. Envie o arquivo de novo."] }, values };
  }

  const supabase = await createClient();
  if (await getDraft(supabase, myExam.exam.id)) redirect(pageOf(userExamId));

  const file = await supabase.storage.from("editais").download(editalPath);
  if (file.error || !file.data) return { fieldErrors: { editalPath: ["O PDF não foi encontrado. Envie o arquivo de novo."] }, values };
  const sha256 = sha256Hex(new Uint8Array(await file.data.arrayBuffer()));

  const baseline = await loadSnapshot(supabase, myExam.exam.id);
  const draft = await createDraft(supabase, { examId: myExam.exam.id, editalPath, sha256, note, baseline });
  if (draft.error) {
    // Someone else started one a moment ago: show theirs.
    if (draft.error.code === "23505") redirect(pageOf(userExamId));
    console.error("startRetification", draft.error);
    return { error: GENERIC_ERROR, values };
  }

  let notice = "retificacao-iniciada";
  if (formData.get("useAi") === "on" && aiAvailable()) {
    try {
      await startEditalReading(user.id, editalPath, { targetId: draft.data.id, alsoRoles: otherRoles(formData, myExam, baseline.roles) });
      notice = "retificacao-lendo";
    } catch (error) {
      if (!(error instanceof EditalError)) console.error("retification reading", error);
      notice = "retificacao-sem-ia";
    }
  }
  revalidatePath(`/concursos/${userExamId}`, "layout");
  redirect(`${pageOf(userExamId)}?aviso=${notice}`);
}

export async function readRetificationWithAi(userExamId: string, versionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const myExam = await editableExam(userExamId);
  if (!myExam) return { error: NOT_ALLOWED };
  if (!aiAvailable()) return { error: "A IA não está disponível agora. Atualize os dados à mão e conclua a retificação." };
  const { supabase, draft } = await currentDraft(myExam, versionId);
  if (!draft?.editalPath) return { error: NO_DRAFT };
  if (!draft.editalPath.startsWith(`${user.id}/`)) return { error: "Só quem enviou o PDF da retificação pode pedir a leitura com IA." };
  try {
    const roles = await supabase.from("exam_roles").select("id, name").eq("exam_id", myExam.exam.id);
    await startEditalReading(user.id, draft.editalPath, { targetId: draft.id, alsoRoles: otherRoles(formData, myExam, roles.data ?? []) });
  } catch (error) {
    if (error instanceof EditalError) return { error: error.message };
    console.error("retification reading", error);
    return { error: GENERIC_ERROR };
  }
  revalidatePath(pageOf(userExamId));
  redirect(pageOf(userExamId));
}

export async function chooseRetificationRole(userExamId: string, versionId: string, roleIndex: number): Promise<{ error?: string }> {
  const user = await requireUser();
  const myExam = await editableExam(userExamId);
  if (!myExam) return { error: NOT_ALLOWED };
  const job = await getEditalJobFor(versionId);
  if (!job) return { error: NO_DRAFT };
  try {
    await chooseEditalRole(user.id, job.id, roleIndex);
    return {};
  } catch (error) {
    return { error: error instanceof EditalError ? error.message : GENERIC_ERROR };
  }
}

/** Applies the ticked changes proposed by the AI reading, for every cargo read; "concluir" also publishes the version. */
export async function applyRetification(userExamId: string, versionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const myExam = await editableExam(userExamId);
  if (!myExam) return { error: NOT_ALLOWED };
  const note = noteSchema.safeParse(formData.get("note") ?? "");
  if (!note.success) return { fieldErrors: fieldErrorsOf(note.error) };
  const { supabase, draft } = await currentDraft(myExam, versionId);
  if (!draft) return { error: NO_DRAFT };
  const job = await getEditalJobFor(draft.id);
  // Recomputed here from the data as it is now: the form only says which lines were ticked.
  const current = await loadSnapshot(supabase, myExam.exam.id);
  const read = job ? readingsFromEdital(job.state, current, myExam.role.id) : null;
  if (!read) return { error: "A leitura com IA ainda não terminou." };
  if (!current.roles.some((r) => r.id === myExam.role.id)) return { error: GENERIC_ERROR };

  const applied = await applyProposals(supabase, myExam.exam.id, current, proposeAll(current, read.readings), formData.getAll("change").map(String));
  if (applied.error === "too_many_topics") return { error: "Até 2000 tópicos por cargo." };
  if (applied.error) return { error: GENERIC_ERROR };

  if (formData.get("intent") === "concluir") return publish(userExamId, myExam, draft, note.data);

  const saved = await supabase.from("exam_edital_versions").update({ note: note.data }).eq("id", draft.id);
  if (saved.error) return { error: GENERIC_ERROR };
  revalidatePath(`/concursos/${userExamId}`, "layout");
  redirect(`${pageOf(userExamId)}?aviso=retificacao-aplicada`);
}

/** Publishes the version with what changed since the retificação started. */
export async function concludeRetification(userExamId: string, versionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const myExam = await editableExam(userExamId);
  if (!myExam) return { error: NOT_ALLOWED };
  const note = noteSchema.safeParse(formData.get("note") ?? "");
  if (!note.success) return { fieldErrors: fieldErrorsOf(note.error) };
  const { draft } = await currentDraft(myExam, versionId);
  if (!draft) return { error: NO_DRAFT };
  return publish(userExamId, myExam, draft, note.data);
}

async function publish(userExamId: string, myExam: MyExam, draft: EditalDraft, note: string | null): Promise<FormState> {
  const supabase = await createClient();
  const baseline = readSnapshot(draft.baseline);
  const now = await loadSnapshot(supabase, myExam.exam.id);
  const changes = baseline ? diffSnapshots(baseline, now) : [];

  const saved = await supabase.from("exam_edital_versions").update({ note }).eq("id", draft.id);
  if (saved.error) return { error: GENERIC_ERROR };
  const published = await publishDraft(supabase, draft.id, changes);
  if (published.error) {
    console.error("publish_edital_version", published.error);
    return { error: GENERIC_ERROR };
  }
  await supabase.from("ai_jobs").delete().eq("target_id", draft.id);

  revalidatePath(`/concursos/${userExamId}`, "layout");
  redirect(`/concursos/${userExamId}/edital/versoes?aviso=retificacao-concluida#versao-${published.data}`);
}

const CANCEL_ERRORS: Record<string, string> = {
  changed: "Os dados do concurso já mudaram nesta retificação. Escolha entre concluir assim mesmo ou desfazer e cancelar.",
  roles_changed:
    "Cargos entraram ou saíram do concurso durante a retificação e não dá para desfazer isso aqui. Conclua a retificação para registrar a mudança.",
  not_undone: "Nem tudo voltou ao que era. Confira as mudanças que restam e conclua ou tente de novo.",
};

/** Cancels the draft; with edits already made, only after undoing them (see cancelDraft). */
export async function cancelRetification(userExamId: string, versionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const myExam = await editableExam(userExamId);
  if (!myExam) return { error: NOT_ALLOWED };
  const { supabase, draft } = await currentDraft(myExam, versionId);
  if (!draft) return { error: NO_DRAFT };

  const outcome = await cancelDraft(supabase, myExam.exam.id, draft, formData.get("intent") === "desfazer");
  if (outcome !== "cancelled" && outcome !== "undone") {
    if (outcome !== "changed") revalidatePath(`/concursos/${userExamId}`, "layout");
    return { error: CANCEL_ERRORS[outcome] ?? GENERIC_ERROR };
  }
  await supabase.from("ai_jobs").delete().eq("target_id", draft.id);
  if (draft.editalPath && draft.editalPath !== myExam.exam.editalPath) await removeFile("editais", draft.editalPath);

  revalidatePath(`/concursos/${userExamId}`, "layout");
  redirect(`/concursos/${userExamId}/edital?aviso=${outcome === "undone" ? "retificacao-desfeita" : "retificacao-cancelada"}`);
}
