"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { AI_ERROR_MESSAGES, aiAvailable, aiErrorMessage } from "@/lib/ai";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, keepValues, type FormState } from "@/lib/auth/schemas";
import { requireUser } from "@/lib/auth/session";
import { getMyExam, isUuid } from "@/lib/exams/queries";
import { MAX_INEDITAS } from "@/lib/questions/inedita-prompts";
import { IneditaError, generateIneditas, type IneditaOutcome } from "@/lib/questions/ineditas";
import { getBanca } from "@/lib/questions/profile-queries";
import { bancaId, editalSubjects } from "@/lib/questions/queries";
import { createClient } from "@/lib/supabase/server";

export type IneditaState = FormState & { outcome?: IneditaOutcome & { subjectId: string; subjectName: string; bancaId: string | null } };

const ineditaSchema = z.object({
  subject: z.string().refine(isUuid, "Escolha a matéria."),
  topic: z.string().trim().max(300, "Use até 300 caracteres.").default(""),
  count: z.coerce.number().int().min(1, "De 1 a 5 questões.").max(MAX_INEDITAS, "De 1 a 5 questões."),
  format: z.enum(["auto", "multiple_choice", "true_false"]).default("auto"),
});

/** Writes inéditas for a matéria of the concurso's edital, in the style of its banca (spec §4.5). */
export async function generateIneditasAction(userExamId: string, _prev: IneditaState, formData: FormData): Promise<IneditaState> {
  const user = await requireUser();
  const values = keepValues(formData, ["subject", "topic", "count", "format"]);
  if (!aiAvailable()) return { error: AI_ERROR_MESSAGES.not_configured, values };
  const parsed = ineditaSchema.safeParse({
    subject: formData.get("subject") ?? "",
    topic: formData.get("topic") ?? "",
    count: formData.get("count") ?? "",
    format: formData.get("format") || "auto",
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  const myExam = await getMyExam(userExamId);
  if (!myExam) return { error: GENERIC_ERROR, values };
  const subjects = await editalSubjects(myExam.role.id);
  if (!subjects.includes(parsed.data.subject)) return { fieldErrors: { subject: ["Escolha uma matéria do edital."] }, values };

  const supabase = await createClient();
  const [{ data: subject }, id] = await Promise.all([
    supabase.from("subjects").select("id, name").eq("id", parsed.data.subject).maybeSingle(),
    bancaId(myExam.exam.banca),
  ]);
  if (!subject) return { error: GENERIC_ERROR, values };
  const banca = id ? await getBanca(id) : null;

  try {
    const outcome = await generateIneditas({
      userId: user.id,
      subject,
      topic: parsed.data.topic,
      count: parsed.data.count,
      format: parsed.data.format,
      banca: banca ? { id: banca.id, name: banca.name } : null,
    });
    return { values, outcome: { ...outcome, subjectId: subject.id, subjectName: subject.name, bancaId: banca?.id ?? null } };
  } catch (error) {
    if (error instanceof IneditaError) return { error: error.message, values };
    return { error: aiErrorMessage(error), values };
  }
}

const listSchema = z.object({
  name: z.string().trim().min(1, "Dê um nome à lista.").max(120, "Use até 120 caracteres."),
  ids: z.array(z.string().refine(isUuid)).min(1).max(MAX_INEDITAS),
});

/** "Criar lista com estas": the inéditas just written, in a list tied to the concurso. */
export async function listFromIneditas(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = listSchema.safeParse({ name: formData.get("name") ?? "", ids: formData.getAll("id").map(String) });
  if (!parsed.success) return { error: GENERIC_ERROR };
  const myExam = await getMyExam(userExamId);
  const supabase = await createClient();
  const { data: list, error } = await supabase
    .from("question_lists")
    .insert({ name: parsed.data.name, user_exam_id: myExam?.id ?? null })
    .select("id")
    .single();
  if (error) return { error: GENERIC_ERROR };
  const { error: itemsError } = await supabase
    .from("question_list_items")
    .insert(parsed.data.ids.map((question_id, position) => ({ list_id: list.id, question_id, position })));
  if (itemsError) {
    await supabase.from("question_lists").delete().eq("id", list.id);
    return { error: GENERIC_ERROR };
  }
  redirect(`/questoes/listas/${list.id}?aviso=lista-criada`);
}
