"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, type FormState } from "@/lib/auth/schemas";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { encodeShortages, MAX_MOCK_QUESTIONS } from "@/lib/mocks/build";
import { createBankMock, createPriorMock, createSheetMock, type CreateMockResult } from "@/lib/mocks/create";
import { examQuestionsByNumber, getMock } from "@/lib/mocks/queries";
import { bankMockSchema, customBlockSchema, priorMockSchema, sheetKeySchema, sheetMockSchema, timerSchema } from "@/lib/mocks/schemas";
import { parseKey } from "@/lib/mocks/score";
import { createClient } from "@/lib/supabase/server";

const listPath = (userExamId: string) => `/concursos/${userExamId}/simulados`;
const mockPath = (userExamId: string, mockId: string) => `${listPath(userExamId)}/${mockId}`;

function keep(formData: FormData) {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) if (typeof value === "string" && !key.startsWith("$")) values[key] = value;
  return values;
}

function afterCreate(userExamId: string, result: CreateMockResult): FormState {
  if ("error" in result) return { error: result.error };
  revalidatePath(listPath(userExamId));
  const missing = Array.from({ length: Math.max(0, ...result.shortages.map((s) => s.block + 1)) }, () => 0);
  for (const s of result.shortages) missing[s.block] = s.missing;
  const encoded = encodeShortages(missing);
  redirect(`${mockPath(userExamId, result.id)}${encoded ? `?faltaram=${encoded}` : ""}`);
}

/**
 * The bank form: size (full or reduced), timer, and the disciplines of each rule block (`block-<i>`, `blocks` =
 * how many). A concurso without rule blocks sends `customQuestions`, `format` and `penalty` instead.
 */
export async function createBankMockAction(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!isUuid(userExamId)) return { error: GENERIC_ERROR };
  const values = keep(formData);
  const base = bankMockSchema.safeParse(Object.fromEntries(formData));
  const timer = timerSchema.safeParse({ timer: formData.get("timer"), duration: formData.get("duration") ?? "" });
  if (!base.success || !timer.success) {
    return { fieldErrors: { ...(base.success ? {} : fieldErrorsOf(base.error)), ...(timer.success ? {} : fieldErrorsOf(timer.error)) }, values };
  }

  let size: { kind: "full" } | { kind: "reduced"; questions: number } = { kind: "full" };
  if (base.data.size === "reduced") {
    const n = Number(base.data.questions);
    if (!base.data.questions || !Number.isInteger(n) || n < 1 || n > MAX_MOCK_QUESTIONS) {
      return { fieldErrors: { questions: ["Informe quantas questões (de 1 a 500)."] }, values };
    }
    size = { kind: "reduced", questions: n };
  }

  let custom: { questions: number; format: "multiple_choice" | "true_false"; penalty: number } | undefined;
  if (formData.has("customQuestions")) {
    const parsed = customBlockSchema.safeParse({ questions: formData.get("customQuestions"), format: formData.get("format"), penalty: formData.get("penalty") });
    if (!parsed.success) {
      const errors = fieldErrorsOf(parsed.error) ?? {};
      return { fieldErrors: { ...errors, customQuestions: errors.questions }, values };
    }
    custom = { questions: parsed.data.questions, format: parsed.data.format, penalty: parsed.data.penalty ? 1 : 0 };
  }

  const blocks = Math.max(0, Math.min(30, Number(formData.get("blocks")) || 0));
  const disciplines = blocks > 0 ? Array.from({ length: blocks }, (_, i) => formData.getAll(`block-${i}`).map(String).filter(Boolean)) : undefined;
  const result = await createBankMock(user.id, userExamId, { title: base.data.title, size, durationMinutes: timer.data, disciplines, custom });
  if ("error" in result) return { error: result.error, values };
  return afterCreate(userExamId, result);
}

export async function createSheetMockAction(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!isUuid(userExamId)) return { error: GENERIC_ERROR };
  const values = keep(formData);
  const parsed = sheetMockSchema.safeParse(Object.fromEntries(formData));
  const timer = timerSchema.safeParse({ timer: formData.get("timer"), duration: formData.get("duration") ?? "" });
  if (!parsed.success || !timer.success) {
    return { fieldErrors: { ...(parsed.success ? {} : fieldErrorsOf(parsed.error)), ...(timer.success ? {} : fieldErrorsOf(timer.error)) }, values };
  }
  const result = await createSheetMock(user.id, {
    userExamId,
    title: parsed.data.title,
    path: parsed.data.path,
    questions: parsed.data.questions,
    format: parsed.data.format,
    penalty: parsed.data.penalty,
    key: parsed.data.key,
    durationMinutes: timer.data,
  });
  if ("error" in result) return { error: result.error, values };
  return afterCreate(userExamId, result);
}

export async function createPriorMockAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = keep(formData);
  const parsed = priorMockSchema.safeParse(Object.fromEntries(formData));
  const timer = timerSchema.safeParse({ timer: formData.get("timer"), duration: formData.get("duration") ?? "" });
  if (!parsed.success || !timer.success) {
    return { fieldErrors: { ...(parsed.success ? {} : fieldErrorsOf(parsed.error)), ...(timer.success ? {} : fieldErrorsOf(timer.error)) }, values };
  }
  let questions: number | undefined;
  if (parsed.data.mode === "sheet" && parsed.data.questions) {
    questions = Number(parsed.data.questions);
    if (!Number.isInteger(questions) || questions < 1 || questions > MAX_MOCK_QUESTIONS) {
      return { fieldErrors: { questions: ["Informe quantas questões (de 1 a 500)."] }, values };
    }
  }
  const result = await createPriorMock(user.id, {
    userExamId: parsed.data.userExamId,
    priorExamId: parsed.data.priorExamId,
    mode: parsed.data.mode,
    penalty: parsed.data.penalty,
    durationMinutes: timer.data,
    questions,
  });
  if ("error" in result) return { error: result.error, values };
  return afterCreate(parsed.data.userExamId, result);
}

export async function startMock(userExamId: string, mockId: string) {
  await requireUser();
  if (!isUuid(userExamId) || !isUuid(mockId)) return;
  const supabase = await createClient();
  await supabase.rpc("start_mock_exam", { target: mockId });
  revalidatePath(listPath(userExamId));
  refresh();
}

export type SaveResult = { ok: true } | { ok: false; closed: boolean };

/** One answer (or its removal) while the simulado is open; RLS refuses it after the deadline. */
export async function saveMockChoice(itemId: string, choice: string | null): Promise<SaveResult> {
  await requireUser();
  if (!isUuid(itemId) || (choice !== null && !/^[A-E]$/.test(choice))) return { ok: false, closed: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("mock_exam_items").update({ choice }).eq("id", itemId).select("id");
  if (error) return { ok: false, closed: false };
  return data.length ? { ok: true } : { ok: false, closed: true };
}

export async function saveMockMark(itemId: string, marked: boolean): Promise<SaveResult> {
  await requireUser();
  if (!isUuid(itemId)) return { ok: false, closed: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("mock_exam_items").update({ marked }).eq("id", itemId).select("id");
  if (error) return { ok: false, closed: false };
  return data.length ? { ok: true } : { ok: false, closed: true };
}

/** Grades (in the database) and shows the result. Also called by the timer at the deadline. */
export async function finishMock(userExamId: string, mockId: string) {
  await requireUser();
  if (!isUuid(userExamId) || !isUuid(mockId)) return;
  const supabase = await createClient();
  await supabase.rpc("finish_mock_exam", { target: mockId });
  revalidatePath(listPath(userExamId));
  revalidatePath("/questoes", "layout");
  redirect(mockPath(userExamId, mockId));
}

/** The official key of an answer sheet with the person's own PDF: typed or pasted, now or later. Regrades. */
export async function saveSheetKey(userExamId: string, mockId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  if (!isUuid(userExamId) || !isUuid(mockId)) return { error: GENERIC_ERROR };
  const parsed = sheetKeySchema.safeParse({ key: formData.get("key") });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values: { key: String(formData.get("key") ?? "") } };
  const found = await getMock(mockId);
  if (!found || found.mock.kind !== "sheet" || found.mock.prior_exam_id) return { error: GENERIC_ERROR };
  const key = parseKey(parsed.data.key, found.items.length);
  const filled = key.filter(Boolean).length;
  if (filled === 0) return { fieldErrors: { key: ["Não achamos nenhuma resposta. Use letras (A–E, C/E, X para anulada)."] }, values: { key: parsed.data.key } };
  const supabase = await createClient();
  const { error } = await supabase.from("mock_exams").update({ sheet_key: key }).eq("id", mockId);
  if (error) return { error: GENERIC_ERROR, values: { key: parsed.data.key } };
  revalidatePath(mockPath(userExamId, mockId));
  revalidatePath(listPath(userExamId));
  return { success: `Gabarito salvo: ${filled} de ${key.length} ${key.length === 1 ? "questão" : "questões"}.` };
}

/** "Criar lista com os erros": the wrong answers of a finished simulado become a question list. */
export async function createMockErrorList(userExamId: string, mockId: string) {
  await requireUser();
  if (!isUuid(userExamId) || !isUuid(mockId)) return;
  const found = await getMock(mockId);
  if (!found?.mock.finished_at) return;
  const byNumber = found.mock.prior_exam_id && found.mock.kind === "sheet" ? await examQuestionsByNumber(found.mock.prior_exam_id) : null;
  const ids = [
    ...new Set(
      found.items
        .filter((item) => item.correct === false)
        .flatMap((item) => item.question_id ?? byNumber?.get(item.position)?.id ?? []),
    ),
  ];
  if (!ids.length) return;
  const supabase = await createClient();
  const { data: list, error } = await supabase
    .from("question_lists")
    .insert({ name: `Erros · ${found.mock.title}`.slice(0, 120), user_exam_id: found.mock.user_exam_id })
    .select("id")
    .single();
  if (error || !list) return;
  const { error: itemsError } = await supabase.from("question_list_items").insert(ids.map((question_id, position) => ({ list_id: list.id, question_id, position })));
  if (itemsError) {
    await supabase.from("question_lists").delete().eq("id", list.id);
    return;
  }
  revalidatePath("/questoes/listas");
  redirect(`/questoes/listas/${list.id}?aviso=lista-criada`);
}

export async function deleteMock(userExamId: string, mockId: string) {
  await requireUser();
  if (!isUuid(userExamId) || !isUuid(mockId)) return;
  const supabase = await createClient();
  const { data } = await supabase.from("mock_exams").delete().eq("id", mockId).select("sheet_path").maybeSingle();
  if (data?.sheet_path) await supabase.storage.from("simulados").remove([data.sheet_path]);
  revalidatePath(listPath(userExamId));
  redirect(listPath(userExamId));
}
