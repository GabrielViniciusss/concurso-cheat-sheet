"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { aiAvailable, aiErrorMessage, AiError } from "@/lib/ai";
import { EditalError, chooseEditalRole, getEditalJob, startEditalReading } from "@/lib/ai/tasks/edital";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, keepValues, type FormState } from "@/lib/auth/schemas";
import { requireUser } from "@/lib/auth/session";
import { hashEditalOf } from "@/lib/exams/edital-hash";
import { EXAM_FIELDS, examFormSchema } from "@/lib/exams/schemas";
import { examRulesSchema } from "@/lib/exams/rules";
import { diffTopics, topicsInputSchema } from "@/lib/exams/topics";
import { ownUploadedPdf } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";

export async function startReading(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!aiAvailable()) return { error: aiErrorMessage(new AiError("not_configured")) };
  const path = formData.get("editalPath")?.toString() ?? "";
  if (!(await ownUploadedPdf("editais", user.id, path))) {
    return { fieldErrors: { editalPath: ["Envie o PDF do edital."] } };
  }
  let jobId: string;
  try {
    jobId = await startEditalReading(user.id, path);
  } catch (error) {
    if (error instanceof EditalError) return { fieldErrors: { editalPath: [error.message] } };
    console.error("startEditalReading", error);
    return { error: GENERIC_ERROR };
  }
  redirect(`/concursos/novo/edital/${jobId}`);
}

export async function chooseRole(jobId: string, roleIndex: number): Promise<{ error?: string }> {
  const user = await requireUser();
  try {
    await chooseEditalRole(user.id, jobId, roleIndex);
    return {};
  } catch (error) {
    return { error: error instanceof EditalError ? error.message : GENERIC_ERROR };
  }
}

export async function joinExistingExam(jobId: string): Promise<{ error?: string }> {
  await requireUser();
  const job = await getEditalJob(jobId);
  const examId = job?.state.existingExamId;
  if (!examId) return { error: "Concurso não encontrado." };
  const supabase = await createClient();
  const roles = await supabase.from("exam_roles").select("id, name").eq("exam_id", examId).order("position");
  const general = job.state.general?.roles[job.state.roleIndex ?? -1];
  const role = roles.data?.find((r) => general && r.name.toLowerCase() === general.name.toLowerCase()) ?? roles.data?.[0];
  if (!role) return { error: "Este concurso ainda não tem cargos." };
  const mine = await supabase.from("user_exams").select("id").eq("role_id", role.id).maybeSingle();
  const userExam = mine.data ?? (await supabase.from("user_exams").insert({ exam_id: examId, role_id: role.id }).select("id").single()).data;
  if (!userExam) return { error: GENERIC_ERROR };
  await supabase.from("ai_jobs").delete().eq("id", jobId);
  revalidatePath("/inicio");
  redirect(`/concursos/${userExam.id}?aviso=concurso-criado`);
}

export async function createFromReading(jobId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = keepValues(formData, [...EXAM_FIELDS]);
  const job = await getEditalJob(jobId);
  if (!job || job.state.phase !== "done") return { error: "A leitura ainda não terminou.", values };

  const parsed = examFormSchema.safeParse({ ...Object.fromEntries(formData), editalPath: job.state.path });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const form = parsed.data;

  let topicsRaw: unknown;
  try {
    topicsRaw = JSON.parse(formData.get("topics")?.toString() ?? "[]");
  } catch {
    return { error: GENERIC_ERROR, values };
  }
  const topics = topicsInputSchema.safeParse(topicsRaw);
  if (!topics.success) return { error: topics.error.issues[0]?.message ?? "Confira o conteúdo.", values };
  const diff = diffTopics([], topics.data);
  if (diff.total > 2000) return { error: "Até 2000 tópicos por cargo.", values };

  // The rules come from the reading as they are; the person adjusts them later in Edital → Regras.
  const aiRules = job.state.role?.rules;
  const rules = examRulesSchema.safeParse(aiRules ? { ...aiRules, page: undefined } : {});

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
      edital_path: job.state.path,
    })
    .select("id")
    .single();
  if (exam.error) return { error: GENERIC_ERROR, values };

  const role = await supabase
    .from("exam_roles")
    .insert({
      exam_id: exam.data.id,
      name: form.roleName,
      vacancies: form.vacancies,
      salary: form.salary,
      ...(rules.success ? { rules: rules.data } : {}),
    })
    .select("id")
    .single();
  const inserted =
    role.error || diff.insert.length === 0
      ? null
      : await supabase.from("edital_topics").insert(diff.insert.map((row) => ({ ...row, role_id: role.data.id })));
  const userExam =
    role.error || inserted?.error
      ? null
      : await supabase.from("user_exams").insert({ exam_id: exam.data.id, role_id: role.data.id }).select("id").single();

  if (!userExam || userExam.error) {
    await supabase.from("exams").delete().eq("id", exam.data.id);
    return { error: GENERIC_ERROR, values };
  }

  // From the bytes of the file, not the job: only the server writes the hash (migration 20261228150000).
  await hashEditalOf(user.id, exam.data.id, job.state.path);
  await supabase.from("ai_jobs").delete().eq("id", jobId);
  revalidatePath("/inicio");
  redirect(`/concursos/${userExam.data.id}/edital?aviso=edital-lido`);
}
