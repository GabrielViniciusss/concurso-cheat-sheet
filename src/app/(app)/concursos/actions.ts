"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, keepValues, type FormState } from "@/lib/auth/schemas";
import { EXAM_FIELDS, examFormSchema } from "@/lib/exams/schemas";
import { hashEditalOf } from "@/lib/exams/edital-hash";
import { examRulesSchema } from "@/lib/exams/rules";
import { diffTopics, topicsInputSchema } from "@/lib/exams/topics";
import { getMyExam } from "@/lib/exams/queries";
import { ownUploadedPdf, removeFile } from "@/lib/storage";
import { writeTopics } from "@/lib/exams/retification-server";

const EDITAL_ERROR = "O PDF do edital não foi encontrado. Envie o arquivo de novo.";

export async function createExam(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = keepValues(formData, [...EXAM_FIELDS]);
  const parsed = examFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const form = parsed.data;

  if (form.editalPath && !(await ownUploadedPdf("editais", user.id, form.editalPath))) {
    return { fieldErrors: { editalPath: [EDITAL_ERROR] }, values };
  }

  const supabase = await createClient();
  const banca = form.banca ? await supabase.rpc("ensure_banca", { banca_name: form.banca }) : null;
  if (banca?.error) return { error: GENERIC_ERROR, values };

  const exam = await supabase
    .from("exams")
    .insert({
      title: form.title,
      organization: form.organization,
      banca_id: banca?.data ?? null,
      official_url: form.officialUrl,
      registration_end: form.registrationEnd,
      exam_date: form.examDate,
      edital_path: form.editalPath,
    })
    .select("id")
    .single();
  if (exam.error) return { error: GENERIC_ERROR, values };

  const role = await supabase
    .from("exam_roles")
    .insert({ exam_id: exam.data.id, name: form.roleName, vacancies: form.vacancies, salary: form.salary })
    .select("id")
    .single();
  const userExam = role.error
    ? null
    : await supabase.from("user_exams").insert({ exam_id: exam.data.id, role_id: role.data.id }).select("id").single();

  if (!userExam || userExam.error) {
    // No partial concurso left behind.
    await supabase.from("exams").delete().eq("id", exam.data.id);
    return { error: GENERIC_ERROR, values };
  }

  if (form.editalPath) await hashEditalOf(user.id, exam.data.id, form.editalPath);
  revalidatePath("/inicio");
  redirect(`/concursos/${userExam.data.id}/edital?aviso=concurso-criado`);
}

export async function updateExam(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const myExam = await getMyExam(userExamId);
  if (!myExam) return { error: "Concurso não encontrado." };
  if (!myExam.exam.canEdit) return { error: "Este concurso é compartilhado; só a administração pode alterá-lo." };

  const values = keepValues(formData, [...EXAM_FIELDS]);
  const parsed = examFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const form = parsed.data;

  const newEdital = form.editalPath && form.editalPath !== myExam.exam.editalPath ? form.editalPath : null;
  if (newEdital && !(await ownUploadedPdf("editais", user.id, newEdital))) {
    return { fieldErrors: { editalPath: [EDITAL_ERROR] }, values };
  }
  const removeEdital = formData.get("removeEdital") === "on";

  const supabase = await createClient();
  const banca = form.banca ? await supabase.rpc("ensure_banca", { banca_name: form.banca }) : null;
  if (banca?.error) return { error: GENERIC_ERROR, values };

  const { error } = await supabase
    .from("exams")
    .update({
      title: form.title,
      organization: form.organization,
      banca_id: banca?.data ?? null,
      official_url: form.officialUrl,
      registration_end: form.registrationEnd,
      exam_date: form.examDate,
      ...(newEdital ? { edital_path: newEdital } : removeEdital ? { edital_path: null } : {}),
    })
    .eq("id", myExam.exam.id);
  if (error) return { error: GENERIC_ERROR, values };

  const roleUpdate = await supabase
    .from("exam_roles")
    .update({ name: form.roleName, vacancies: form.vacancies, salary: form.salary })
    .eq("id", myExam.role.id);
  if (roleUpdate.error) return { error: GENERIC_ERROR, values };

  // A new PDF: the database cleared the old hash; store the new file's (removing the PDF leaves it empty).
  if (newEdital) await hashEditalOf(user.id, myExam.exam.id, newEdital);

  if ((newEdital || removeEdital) && myExam.exam.editalPath) {
    // A PDF that is part of the edital's history (a retificação) stays: "O que mudou" links to it.
    const inHistory = await supabase.from("exam_edital_versions").select("id").eq("edital_path", myExam.exam.editalPath).limit(1);
    if (!inHistory.error && inHistory.data.length === 0) await removeFile("editais", myExam.exam.editalPath);
  }

  revalidatePath(`/concursos/${userExamId}`, "layout");
  redirect(`/concursos/${userExamId}?aviso=concurso-salvo`);
}

export async function deleteMyExam(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const myExam = await getMyExam(userExamId);
  if (!myExam) return { error: "Concurso não encontrado." };
  if (formData.get("confirm")?.toString().trim().toUpperCase() !== "EXCLUIR") {
    return { fieldErrors: { confirm: ["Digite EXCLUIR para confirmar."] } };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("user_exams").delete().eq("id", userExamId);
  if (error) return { error: GENERIC_ERROR };

  // A concurso typed in by hand belongs only to its creator: it goes too, with the PDFs of every edital version.
  // Materials stay in the library.
  if (myExam.exam.canEdit && !myExam.exam.isPublic) {
    const versions = await supabase.from("exam_edital_versions").select("edital_path").eq("exam_id", myExam.exam.id);
    await supabase.from("exams").delete().eq("id", myExam.exam.id);
    const paths = new Set([myExam.exam.editalPath, ...(versions.data ?? []).map((v) => v.edital_path)]);
    for (const path of paths) await removeFile("editais", path);
  }

  revalidatePath("/inicio");
  redirect("/inicio?aviso=concurso-excluido");
}

export async function saveRules(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const myExam = await getMyExam(userExamId);
  if (!myExam?.exam.canEdit) return { error: "Você não pode alterar as regras deste concurso." };

  let raw: unknown;
  try {
    raw = JSON.parse(formData.get("rules")?.toString() ?? "{}");
  } catch {
    return { error: GENERIC_ERROR };
  }
  const parsed = examRulesSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Confira os campos.", fieldErrors: fieldErrorsOf(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("exam_roles").update({ rules: parsed.data }).eq("id", myExam.role.id);
  if (error) return { error: GENERIC_ERROR };

  revalidatePath(`/concursos/${userExamId}`, "layout");
  return { success: "Regras da prova salvas." };
}

export async function saveTopics(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const myExam = await getMyExam(userExamId);
  if (!myExam?.exam.canEdit) return { error: "Você não pode alterar o conteúdo deste concurso." };

  let raw: unknown;
  try {
    raw = JSON.parse(formData.get("topics")?.toString() ?? "[]");
  } catch {
    return { error: GENERIC_ERROR };
  }
  const parsed = topicsInputSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira os campos." };

  const supabase = await createClient();
  const existing = await supabase
    .from("edital_topics")
    .select("id, discipline, text, position")
    .eq("role_id", myExam.role.id)
    .is("retired_at", null)
    .order("position");
  if (existing.error) return { error: GENERIC_ERROR };

  const diff = diffTopics(existing.data, parsed.data);
  if (diff.total > 2000) return { error: "Até 2000 tópicos por cargo." };

  // Topics leaving the edital are retired, not deleted, while a material or schedule block links to them.
  const written = await writeTopics(supabase, myExam.role.id, diff);
  if (written.error) return { error: GENERIC_ERROR };

  revalidatePath(`/concursos/${userExamId}`, "layout");
  return { success: diff.total === 1 ? "1 tópico salvo." : `${diff.total} tópicos salvos.` };
}

/** Hides the "já está no catálogo" line of a private copy for this catalog concurso (decision 0013). */
export async function dismissCatalogHint(userExamId: string, catalogExamId: string): Promise<void> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("user_exams").update({ catalog_hint_dismissed: catalogExamId }).eq("id", userExamId);
  if (error) console.error("dismissCatalogHint", error);
  revalidatePath(`/concursos/${userExamId}`, "layout");
}
