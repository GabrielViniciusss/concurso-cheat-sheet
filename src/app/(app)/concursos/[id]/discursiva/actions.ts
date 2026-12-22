"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AI_ERROR_MESSAGES, aiAvailable, aiErrorMessage } from "@/lib/ai";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { fieldErrorsOf, keepValues, type FormState } from "@/lib/auth/schemas";
import { requireUser } from "@/lib/auth/session";
import { EssayError, attemptPath, correctAttempt, generateTheme, rewriteAttempt } from "@/lib/essays/ai";
import { MAX_TEXT, aiThemeSchema, normalizeTheme, promptFormSchema, rubricFromField, type AiTheme } from "@/lib/essays/model";
import { getAttempt, getPrompt } from "@/lib/essays/queries";
import { getMyExam, isUuid } from "@/lib/exams/queries";
import { createClient } from "@/lib/supabase/server";

const FIELDS = ["title", "statement", "min_lines", "max_lines", "max_score", "rubric"];

function parsePromptForm(formData: FormData) {
  return promptFormSchema.safeParse({
    title: formData.get("title") ?? "",
    statement: formData.get("statement") ?? "",
    min_lines: formData.get("min_lines") ?? "",
    max_lines: formData.get("max_lines") ?? "",
    max_score: String(formData.get("max_score") ?? "").replace(",", "."),
    rubric: rubricFromField(formData.get("rubric")),
  });
}

export async function createPrompt(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const values = keepValues(formData, FIELDS);
  const parsed = parsePromptForm(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const exam = await getMyExam(userExamId);
  if (!exam) return { error: "Concurso não encontrado.", values };
  const supabase = await createClient();
  const d = parsed.data;
  const { data, error } = await supabase
    .from("essay_prompts")
    .insert({
      user_exam_id: exam.id,
      origin: "user",
      title: d.title,
      statement: d.statement,
      min_lines: d.min_lines,
      max_lines: d.max_lines,
      max_score: d.max_score,
      rubric: d.rubric.length ? d.rubric : null,
    })
    .select("id")
    .single();
  if (error) return { error: GENERIC_ERROR, values };
  redirect(`/concursos/${exam.id}/discursiva/${data.id}?aviso=tema-criado`);
}

export async function updatePrompt(promptId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const values = keepValues(formData, FIELDS);
  const parsed = parsePromptForm(formData);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const prompt = await getPrompt(promptId);
  if (!prompt) return { error: "Tema não encontrado.", values };
  const supabase = await createClient();
  const d = parsed.data;
  const { error } = await supabase
    .from("essay_prompts")
    .update({
      title: d.title,
      statement: d.statement,
      min_lines: d.min_lines,
      max_lines: d.max_lines,
      max_score: d.max_score,
      rubric: d.rubric.length ? d.rubric : null,
    })
    .eq("id", prompt.id);
  if (error) return { error: GENERIC_ERROR, values };
  revalidatePath(`/concursos/${prompt.userExamId}/discursiva`);
  redirect(`/concursos/${prompt.userExamId}/discursiva/${prompt.id}?aviso=tema-salvo`);
}

export async function deletePrompt(promptId: string): Promise<void> {
  await requireUser();
  const prompt = await getPrompt(promptId);
  if (!prompt) redirect("/concursos");
  const supabase = await createClient();
  const { error } = await supabase.from("essay_prompts").delete().eq("id", prompt.id);
  if (error) throw error;
  revalidatePath(`/concursos/${prompt.userExamId}/discursiva`);
  redirect(`/concursos/${prompt.userExamId}/discursiva?aviso=tema-excluido`);
}

export type ThemeState = { error?: string; theme?: AiTheme; wish?: string; avoid?: string[] };

/** "Gerar tema com IA": returns the theme for the page to show. Nothing is saved here (rule 2). */
export async function generateThemeAction(userExamId: string, prev: ThemeState, formData: FormData): Promise<ThemeState> {
  const user = await requireUser();
  const wish = String(formData.get("wish") ?? "").slice(0, 500);
  if (!aiAvailable()) return { error: AI_ERROR_MESSAGES.not_configured, wish };
  // "Gerar outro" sends the theme just shown, so the next one is different.
  const avoid = [...(prev.avoid ?? []), ...(formData.get("again") && prev.theme ? [prev.theme.titulo] : [])].slice(-5);
  try {
    const theme = await generateTheme(user, userExamId, wish, avoid);
    return { theme, wish, avoid };
  } catch (error) {
    if (error instanceof EssayError) return { error: error.message, wish, avoid };
    return { error: aiErrorMessage(error), wish, avoid };
  }
}

/** "Salvar tema": the AI theme the person approved, checked again before it is stored. */
export async function saveAiTheme(userExamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  let theme: AiTheme;
  try {
    theme = normalizeTheme(aiThemeSchema.parse(JSON.parse(String(formData.get("theme") ?? ""))));
  } catch {
    return { error: "Não deu para salvar este tema. Gere outro e tente de novo." };
  }
  const exam = await getMyExam(userExamId);
  if (!exam) return { error: "Concurso não encontrado." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("essay_prompts")
    .insert({
      user_exam_id: exam.id,
      origin: "ai",
      title: theme.titulo,
      statement: theme.enunciado,
      min_lines: theme.linhas_min,
      max_lines: theme.linhas_max,
      max_score: theme.nota_max,
      rubric: theme.espelho,
    })
    .select("id")
    .single();
  if (error) return { error: GENERIC_ERROR };
  redirect(`/concursos/${exam.id}/discursiva/${data.id}?aviso=tema-criado`);
}

const limitSchema = z.preprocess(
  (v) => (v === "" || v === undefined || v === null ? null : v),
  z.coerce.number({ error: "Use um número de minutos." }).int("Use minutos inteiros.").min(1, "Pelo menos 1 minuto.").max(600, "Até 600 minutos.").nullable(),
);

export async function startAttempt(promptId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const values = keepValues(formData, ["limit_minutes"]);
  const parsed = limitSchema.safeParse(formData.get("limit_minutes") ?? "");
  if (!parsed.success) return { fieldErrors: { limit_minutes: [parsed.error.issues[0].message] }, values };
  const prompt = await getPrompt(promptId);
  if (!prompt) return { error: "Tema não encontrado.", values };
  const supabase = await createClient();
  const { data, error } = await supabase.from("essay_attempts").insert({ prompt_id: prompt.id, limit_minutes: parsed.data }).select("id").single();
  if (error) return { error: GENERIC_ERROR, values };
  redirect(attemptPath(prompt.userExamId, data.id));
}

export type SaveResult = { ok: true; savedAt: string } | { ok: false; error: string; submitted?: boolean };

/** Autosave of the text while writing. Refused (by RLS too) once the attempt was submitted. */
export async function saveAttemptText(attemptId: string, text: string): Promise<SaveResult> {
  await requireUser();
  if (!isUuid(attemptId) || typeof text !== "string") return { ok: false, error: GENERIC_ERROR };
  if (text.length > MAX_TEXT) return { ok: false, error: `O texto passou de ${MAX_TEXT.toLocaleString("pt-BR")} caracteres.` };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("essay_attempts")
    .update({ text })
    .eq("id", attemptId)
    .is("submitted_at", null)
    .select("updated_at");
  if (error) return { ok: false, error: "Não deu para salvar agora." };
  if (!data.length) return { ok: false, error: "Esta tentativa já foi enviada e não pode mais mudar.", submitted: true };
  return { ok: true, savedAt: data[0].updated_at };
}

export async function submitAttempt(attemptId: string, text: string): Promise<SaveResult> {
  await requireUser();
  if (!isUuid(attemptId) || typeof text !== "string") return { ok: false, error: GENERIC_ERROR };
  if (text.length > MAX_TEXT) return { ok: false, error: `O texto passou de ${MAX_TEXT.toLocaleString("pt-BR")} caracteres.` };
  if (!text.trim()) return { ok: false, error: "Escreva o texto antes de enviar." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("essay_attempts")
    .update({ text, submitted_at: new Date().toISOString() })
    .eq("id", attemptId)
    .is("submitted_at", null)
    .select("updated_at, prompt:essay_prompts!inner ( id, user_exam_id )");
  if (error) return { ok: false, error: "Não deu para enviar agora. Seu texto continua aqui; tente de novo." };
  if (!data.length) return { ok: false, error: "Esta tentativa já foi enviada.", submitted: true };
  const prompt = data[0].prompt as { id: string; user_exam_id: string };
  revalidatePath(attemptPath(prompt.user_exam_id, attemptId));
  revalidatePath(`/concursos/${prompt.user_exam_id}/discursiva/${prompt.id}`);
  return { ok: true, savedAt: data[0].updated_at };
}

export async function deleteAttempt(attemptId: string): Promise<void> {
  await requireUser();
  const attempt = await getAttempt(attemptId);
  if (!attempt) redirect("/concursos");
  const supabase = await createClient();
  const { error } = await supabase.from("essay_attempts").delete().eq("id", attempt.id);
  if (error) throw error;
  revalidatePath(`/concursos/${attempt.prompt.userExamId}/discursiva`);
  redirect(`/concursos/${attempt.prompt.userExamId}/discursiva/${attempt.prompt.id}?aviso=tentativa-excluida`);
}

export type AiState = { error?: string; done?: number };

async function runAi(attemptId: string, work: (user: { id: string }) => Promise<unknown>): Promise<AiState> {
  const user = await requireUser();
  if (!isUuid(attemptId)) return { error: "Tentativa não encontrada." };
  if (!aiAvailable()) return { error: AI_ERROR_MESSAGES.not_configured };
  const attempt = await getAttempt(attemptId);
  if (!attempt) return { error: "Tentativa não encontrada." };
  try {
    await work(user);
  } catch (error) {
    if (error instanceof EssayError) return { error: error.message };
    return { error: aiErrorMessage(error) };
  }
  revalidatePath(attemptPath(attempt.prompt.userExamId, attempt.id));
  revalidatePath(`/concursos/${attempt.prompt.userExamId}/discursiva/${attempt.prompt.id}`);
  return { done: Date.now() };
}

export async function correctWithAi(attemptId: string): Promise<AiState> {
  return runAi(attemptId, (user) => correctAttempt(user, attemptId));
}

export async function rewriteWithAi(attemptId: string): Promise<AiState> {
  return runAi(attemptId, (user) => rewriteAttempt(user, attemptId));
}
