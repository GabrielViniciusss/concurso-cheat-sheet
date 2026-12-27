"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, keepValues, type FormState } from "@/lib/auth/schemas";
import { requireUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/exams/queries";
import { filterName, parseFilter, type BankFilter } from "@/lib/questions/model";
import { expireBancaProfile, expireProfileOfExam, expireProfileOfQuestion } from "@/lib/questions/profile-cache";
import { searchIds } from "@/lib/questions/queries";
import { listNameSchema, manualQuestionSchema, reportSchema } from "@/lib/questions/schemas";
import { MAX_BLOCKS_PER_DAY } from "@/lib/schedule/model";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";

export type AnswerResult = {
  error?: string;
  correct?: boolean | null;
  answer?: string | null;
  explanation?: string | null;
  choice?: string;
};

/** Saves the answer (graded by the database) and returns the official answer, now readable. */
export async function answerQuestion(questionId: string, choice: string, listId: string | null): Promise<AnswerResult> {
  await requireUser();
  if (!isUuid(questionId) || !/^[A-E]$/.test(choice)) return { error: "Escolha uma alternativa." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("question_answers")
    .insert({ question_id: questionId, choice, list_id: listId && isUuid(listId) ? listId : null })
    .select("correct")
    .single();
  if (error) return { error: GENERIC_ERROR };
  const { data: key } = await supabase.rpc("question_answer_key", { question_ids: [questionId] });
  revalidatePath("/questoes", "layout");
  return { correct: data.correct, answer: key?.[0]?.answer ?? null, explanation: key?.[0]?.explanation ?? null, choice };
}

export type MarkKind = "difficult" | "review" | "favorite";

export async function setMark(questionId: string, kind: MarkKind, value: boolean) {
  const user = await requireUser();
  if (!isUuid(questionId) || !["difficult", "review", "favorite"].includes(kind)) return { error: GENERIC_ERROR };
  const supabase = await createClient();
  const patch: Partial<Record<MarkKind, boolean>> = { [kind]: value };
  const { data: current } = await supabase.from("question_marks").select("question_id").eq("question_id", questionId).maybeSingle();
  const { error } = current
    ? await supabase.from("question_marks").update(patch).eq("question_id", questionId).eq("user_id", user.id)
    : await supabase.from("question_marks").insert({ question_id: questionId, ...patch });
  if (error) return { error: GENERIC_ERROR };
  revalidatePath("/questoes", "layout");
  return {};
}

export async function saveNote(questionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!isUuid(questionId)) return { error: GENERIC_ERROR };
  const note = String(formData.get("note") ?? "").trim().slice(0, 4000) || null;
  const supabase = await createClient();
  const { data: current } = await supabase.from("question_marks").select("question_id").eq("question_id", questionId).maybeSingle();
  const { error } = current
    ? await supabase.from("question_marks").update({ note }).eq("question_id", questionId).eq("user_id", user.id)
    : await supabase.from("question_marks").insert({ question_id: questionId, note });
  if (error) return { error: GENERIC_ERROR };
  revalidatePath(`/questoes/${questionId}`);
  return { success: note ? "Anotação salva." : "Anotação apagada." };
}

export async function reportQuestion(questionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  if (!isUuid(questionId)) return { error: GENERIC_ERROR };
  const parsed = reportSchema.safeParse({ reason: formData.get("reason") });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values: keepValues(formData, ["reason"]) };
  const supabase = await createClient();
  const { error } = await supabase.from("question_reports").insert({ question_id: questionId, reason: parsed.data.reason });
  if (error?.code === "23505") return { success: "Você já reportou esta questão. Obrigado!" };
  if (error) return { error: GENERIC_ERROR };
  return { success: "Obrigado! Vamos conferir a questão." };
}

// Lists ----------------------------------------------------------------------------------------------

const MAX_LIST = 200;

/**
 * A list from the bank filter: the questions matching it now, frozen in a list. `scope` is the concurso tab's
 * restriction (its edital's matérias and banca), passed from the page.
 */
export async function createListFromFilter(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = listNameSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
  const filter: BankFilter = parseFilter(Object.fromEntries(new URLSearchParams(String(formData.get("filter") ?? ""))));
  const userExamId = String(formData.get("userExamId") ?? "");
  const subjects = formData.getAll("scopeSubject").map(String).filter(isUuid);
  const banca = String(formData.get("scopeBanca") ?? "");
  const size = Math.min(Math.max(Number(formData.get("size")) || 20, 1), MAX_LIST);
  const ids = await searchIds(filter, { subjects, banca: isUuid(banca) ? banca : undefined }, size);
  if (!ids.length) return { error: "Nenhuma questão com esses filtros." };

  const supabase = await createClient();
  const { data: list, error } = await supabase
    .from("question_lists")
    .insert({
      name: parsed.data.name,
      user_exam_id: isUuid(userExamId) ? userExamId : null,
      source: filter as unknown as Json,
    })
    .select("id")
    .single();
  if (error) return { error: GENERIC_ERROR };
  const { error: itemsError } = await supabase
    .from("question_list_items")
    .insert(ids.map((question_id, position) => ({ list_id: list.id, question_id, position })));
  if (itemsError) {
    await supabase.from("question_lists").delete().eq("id", list.id);
    return { error: GENERIC_ERROR };
  }
  revalidatePath("/questoes/listas");
  redirect(`/questoes/listas/${list.id}?aviso=lista-criada`);
}

/** Adds one question to an existing list, or to a new one named on the spot. */
export async function addToList(questionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  if (!isUuid(questionId)) return { error: GENERIC_ERROR };
  const supabase = await createClient();
  let listId = String(formData.get("listId") ?? "");
  if (listId === "new" || !listId) {
    const parsed = listNameSchema.safeParse({ name: formData.get("name") });
    if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
    const { data, error } = await supabase.from("question_lists").insert({ name: parsed.data.name }).select("id").single();
    if (error) return { error: GENERIC_ERROR };
    listId = data.id;
  } else if (!isUuid(listId)) return { error: GENERIC_ERROR };

  const { data: last } = await supabase
    .from("question_list_items")
    .select("position")
    .eq("list_id", listId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase
    .from("question_list_items")
    .insert({ list_id: listId, question_id: questionId, position: (last?.position ?? -1) + 1 });
  if (error?.code === "23505") return { success: "A questão já estava nessa lista." };
  if (error) return { error: GENERIC_ERROR };
  revalidatePath("/questoes/listas", "layout");
  return { success: "Questão adicionada à lista." };
}

export async function removeFromList(listId: string, questionId: string) {
  await requireUser();
  if (!isUuid(listId) || !isUuid(questionId)) return;
  const supabase = await createClient();
  await supabase.from("question_list_items").delete().eq("list_id", listId).eq("question_id", questionId);
  revalidatePath(`/questoes/listas/${listId}`);
}

/** "Zerar": the list starts over; answers stay in the history (and in the ranking). */
export async function resetList(listId: string) {
  await requireUser();
  if (!isUuid(listId)) return;
  const supabase = await createClient();
  await supabase.from("question_answers").update({ cleared_at: new Date().toISOString() }).eq("list_id", listId).is("cleared_at", null);
  revalidatePath(`/questoes/listas/${listId}`);
  redirect(`/questoes/listas/${listId}?aviso=lista-zerada`);
}

export async function renameList(listId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  if (!isUuid(listId)) return { error: GENERIC_ERROR };
  const parsed = listNameSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("question_lists").update({ name: parsed.data.name }).eq("id", listId);
  if (error) return { error: GENERIC_ERROR };
  revalidatePath(`/questoes/listas/${listId}`);
  return { success: "Nome salvo." };
}

export async function deleteList(listId: string) {
  await requireUser();
  if (!isUuid(listId)) return;
  const supabase = await createClient();
  await supabase.from("question_lists").delete().eq("id", listId);
  revalidatePath("/questoes/listas");
  redirect("/questoes/listas?aviso=lista-excluida");
}

/** The error notebook's pending questions as a list, to redo them in a row. */
export async function listFromErrors() {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.rpc("error_notebook");
  const ids = (data ?? []).filter((r) => r.pending).map((r) => r.question_id).slice(0, MAX_LIST);
  if (!ids.length) redirect("/questoes/erros");
  const today = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const { data: list, error } = await supabase
    .from("question_lists")
    .insert({ name: `Refazer erros · ${today}`, source: { situation: "wrong" } })
    .select("id")
    .single();
  if (error) redirect("/questoes/erros");
  await supabase.from("question_list_items").insert(ids.map((question_id, position) => ({ list_id: list.id, question_id, position })));
  revalidatePath("/questoes/listas");
  redirect(`/questoes/listas/${list.id}?aviso=lista-criada`);
}

// Saved filters --------------------------------------------------------------------------------------

export async function saveFilter(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const filter = parseFilter(Object.fromEntries(new URLSearchParams(String(formData.get("filter") ?? ""))));
  const name = String(formData.get("name") ?? "").trim() || filterName(filter, {});
  const userExamId = String(formData.get("userExamId") ?? "");
  const supabase = await createClient();
  const { error } = await supabase
    .from("saved_filters")
    .insert({ name: name.slice(0, 120), filter: filter as unknown as NonNullable<Json>, user_exam_id: isUuid(userExamId) ? userExamId : null });
  if (error) return { error: GENERIC_ERROR };
  revalidatePath("/questoes", "layout");
  return { success: "Filtro salvo." };
}

export async function deleteFilter(filterId: string) {
  await requireUser();
  if (!isUuid(filterId)) return;
  const supabase = await createClient();
  await supabase.from("saved_filters").delete().eq("id", filterId);
  revalidatePath("/questoes", "layout");
}

// Own questions --------------------------------------------------------------------------------------

function manualForm(formData: FormData) {
  return manualQuestionSchema.safeParse({
    format: formData.get("format"),
    statement: formData.get("statement"),
    options: formData.getAll("option"),
    answer: formData.get("answer") ?? "",
    subject: formData.get("subject") ?? "",
    topic: formData.get("topic") ?? "",
    difficulty: formData.get("difficulty") ?? "",
    explanation: formData.get("explanation") ?? "",
  });
}

const MANUAL_FIELDS = ["format", "statement", "subject", "topic", "difficulty", "explanation", "answer"];

async function classification(subject: string, topic: string) {
  if (!subject) return { subject_id: null, subject_topic_id: null };
  const supabase = await createClient();
  const { data: subjectId } = await supabase.rpc("ensure_subject", { subject_name: subject });
  if (!subjectId || !topic) return { subject_id: subjectId ?? null, subject_topic_id: null };
  const { data: topicId } = await supabase.rpc("ensure_subject_topic", { target_subject: subjectId, topic_name: topic });
  return { subject_id: subjectId, subject_topic_id: topicId ?? null };
}

function optionRows(format: string, options: string[]) {
  return format === "multiple_choice"
    ? options.map((text, i) => ({ letter: "ABCDE"[i], text })).filter((o) => o.text)
    : [];
}

/** A question typed in by hand: private to its author until proposed to the bank (stage 8 reviews proposals). */
export async function createManualQuestion(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = keepValues(formData, MANUAL_FIELDS);
  formData.getAll("option").forEach((o, i) => (values[`option${i}`] = String(o)));
  const parsed = manualForm(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const form = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("questions")
    .insert({
      origin: "manual",
      owner_id: user.id,
      format: form.format,
      statement: form.statement,
      options: optionRows(form.format, form.options) as unknown as NonNullable<Json>,
      answer: form.answer,
      difficulty: form.difficulty ? Number(form.difficulty) : null,
      explanation: form.explanation || null,
      ...(await classification(form.subject, form.topic)),
    })
    .select("id")
    .single();
  if (error) return { error: GENERIC_ERROR, values };
  revalidatePath("/questoes", "layout");
  redirect(`/questoes/${data.id}?aviso=questao-criada`);
}

export async function updateManualQuestion(questionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  if (!isUuid(questionId)) return { error: GENERIC_ERROR };
  const values = keepValues(formData, MANUAL_FIELDS);
  formData.getAll("option").forEach((o, i) => (values[`option${i}`] = String(o)));
  const parsed = manualForm(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const form = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("questions")
    .update({
      statement: form.statement,
      options: optionRows(form.format, form.options) as unknown as NonNullable<Json>,
      answer: form.answer,
      difficulty: form.difficulty ? Number(form.difficulty) : null,
      explanation: form.explanation || null,
      ...(await classification(form.subject, form.topic)),
    })
    .eq("id", questionId)
    .select("id");
  if (error || !data?.length) return { error: "Esta questão não pode mais ser editada.", values };
  revalidatePath("/questoes", "layout");
  redirect(`/questoes/${questionId}?aviso=questao-salva`);
}

export async function deleteManualQuestion(questionId: string) {
  await requireUser();
  if (!isUuid(questionId)) return;
  const supabase = await createClient();
  await supabase.from("questions").delete().eq("id", questionId);
  revalidatePath("/questoes", "layout");
  redirect("/questoes?aviso=questao-excluida");
}

/** Marks an own question as proposed to the bank; it stays private until reviewed (stage 8). */
export async function proposeQuestion(questionId: string) {
  await requireUser();
  if (!isUuid(questionId)) return;
  const supabase = await createClient();
  await supabase.from("questions").update({ proposed_at: new Date().toISOString() }).eq("id", questionId).is("proposed_at", null);
  revalidatePath(`/questoes/${questionId}`);
}

// Ranking --------------------------------------------------------------------------------------------

export async function setRankingOptOut(optOut: boolean) {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.from("profiles").update({ ranking_opt_out: optOut }).eq("id", user.id);
  revalidatePath("/questoes/ranking");
  revalidatePath("/conta");
}

// Admin ----------------------------------------------------------------------------------------------

/** Hides (or shows again) a bank question, an exam or all original questions of a banca. Admins only. */
export async function setHidden(target: "question" | "exam" | "banca", id: string, hidden: boolean) {
  const user = await requireUser();
  if (!user.isAdmin || !isUuid(id)) return;
  const admin = createAdminClient();
  if (target === "question") await admin.from("questions").update({ hidden }).eq("id", id);
  else if (target === "exam") await admin.from("prior_exams").update({ hidden }).eq("id", id);
  else await admin.from("bancas").update({ originals_hidden: hidden }).eq("id", id);
  if (target === "question") await expireProfileOfQuestion(id);
  else if (target === "exam") await expireProfileOfExam(id);
  else expireBancaProfile(id);
  revalidatePath("/questoes", "layout");
}

// Schedule ---------------------------------------------------------------------------------------------

/** "Resolver N questões" on a day of a concurso's schedule: a block that opens the list and shows its progress. */
export async function scheduleList(listId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const userExamId = String(formData.get("userExamId") ?? "");
  const date = String(formData.get("date") ?? "");
  if (!isUuid(listId) || !isUuid(userExamId)) return { error: "Escolha o concurso." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { fieldErrors: { date: ["Informe uma data válida."] } };
  const supabase = await createClient();
  const [{ data: schedule }, { data: list }] = await Promise.all([
    supabase.from("schedules").select("id").eq("user_exam_id", userExamId).eq("status", "active").maybeSingle(),
    supabase.from("question_lists").select("name").eq("id", listId).maybeSingle(),
  ]);
  if (!schedule) return { error: "Este concurso não tem cronograma ativo." };
  if (!list) return { error: GENERIC_ERROR };

  let { data: session } = await supabase.from("schedule_sessions").select("id, kind").eq("schedule_id", schedule.id).eq("date", date).maybeSingle();
  if (!session) {
    const created = await supabase.from("schedule_sessions").insert({ schedule_id: schedule.id, date, title: "", kind: "study" }).select("id, kind").single();
    if (created.error) return { error: GENERIC_ERROR };
    session = created.data;
  }
  if (session.kind === "rest") return { fieldErrors: { date: ["Esse dia é de folga no cronograma. Escolha outro."] } };
  const { count } = await supabase.from("schedule_blocks").select("id", { count: "exact", head: true }).eq("session_id", session.id);
  if ((count ?? 0) >= MAX_BLOCKS_PER_DAY) {
    return { fieldErrors: { date: [`Esse dia já tem ${MAX_BLOCKS_PER_DAY} blocos. Escolha outro dia.`] } };
  }
  const { error } = await supabase.from("schedule_blocks").insert({
    session_id: session.id,
    discipline: "Questões",
    // The block's link already says "Resolver N questões" and, later, the score.
    title: list.name.slice(0, 200),
    list_id: listId,
    position: count ?? 0,
  });
  if (error) return { error: GENERIC_ERROR };
  revalidatePath(`/concursos/${userExamId}`, "layout");
  return { success: "Pronto: a lista está no cronograma." };
}
