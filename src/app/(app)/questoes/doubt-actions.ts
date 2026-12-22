"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { GENERIC_ERROR } from "@/lib/auth/errors";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { requestGlobalAddition } from "@/lib/materials/global";
import { acceptProposal, createProposal, ProposalError, rejectProposal } from "@/lib/proposals/apply";
import { askAboutQuestion, doubtMaterials, verifyDoubt, type AskResult, type DoubtMaterial } from "@/lib/questions/doubts";
import { doubtAppendText, MAX_DOUBT_ANSWER, MAX_DOUBT_MESSAGE, MAX_HISTORY_TURNS } from "@/lib/questions/doubts-model";
import { createClient } from "@/lib/supabase/server";

function refresh() {
  revalidatePath("/questoes", "layout");
  revalidatePath("/concursos/[id]/questoes", "page");
}

const askSchema = z.object({
  message: z.string().trim().min(1).max(MAX_DOUBT_MESSAGE),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(MAX_DOUBT_ANSWER) }))
    .max(MAX_HISTORY_TURNS * 4),
  reveal: z.boolean(),
});

/** One message of the conversation about a question. Spends the person's AI quota. */
export async function askQuestionAi(
  questionId: string,
  input: { message: string; history: { role: "user" | "assistant"; text: string }[]; reveal: boolean },
): Promise<AskResult> {
  const user = await requireUser();
  if (!isUuid(questionId)) return { ok: false, error: "Questão não encontrada." };
  const parsed = askSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: `Escreva uma pergunta de até ${MAX_DOUBT_MESSAGE} caracteres.` };
  return askAboutQuestion(user.id, questionId, parsed.data.message, parsed.data.history, parsed.data.reveal);
}

export type SaveDoubtResult = { error?: string; id?: string };

export async function saveDoubt(questionId: string, question: string, answer: string, token: string): Promise<SaveDoubtResult> {
  const user = await requireUser();
  if (!isUuid(questionId) || typeof question !== "string" || typeof answer !== "string" || typeof token !== "string") return { error: GENERIC_ERROR };
  const q = question.trim();
  if (!q || q.length > MAX_DOUBT_MESSAGE || !answer.trim() || answer.length > MAX_DOUBT_ANSWER) return { error: GENERIC_ERROR };
  // Only an answer the AI really gave (signed when it was sent) is saved as "resposta da IA".
  if (!verifyDoubt(user.id, questionId, question.trim(), answer, token)) return { error: "Esta resposta não pode ser salva. Pergunte de novo." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("saved_doubts").insert({ question_id: questionId, question: q, answer }).select("id").single();
  if (error) return { error: GENERIC_ERROR };
  refresh();
  return { id: data.id };
}

export async function deleteDoubt(doubtId: string): Promise<{ error?: string }> {
  await requireUser();
  if (!isUuid(doubtId)) return { error: GENERIC_ERROR };
  const supabase = await createClient();
  const { error } = await supabase.from("saved_doubts").delete().eq("id", doubtId);
  if (error) return { error: GENERIC_ERROR };
  refresh();
  return {};
}

export async function materialsForDoubt(): Promise<DoubtMaterial[]> {
  const user = await requireUser();
  return doubtMaterials(user.id);
}

export type AddToMaterialResult =
  | { error: string }
  | { kind: "proposal"; proposalId: string; materialTitle: string; text: string }
  | { kind: "request"; message: string };

/**
 * Adds a saved doubt to one of the person's materials, as the AI would: a "material_append" proposal the person
 * accepts or refuses. A link to a global material is never written by people: the addition goes to the admin.
 */
export async function addDoubtToMaterial(doubtId: string, materialId: string): Promise<AddToMaterialResult> {
  const user = await requireUser();
  if (!isUuid(doubtId) || !isUuid(materialId)) return { error: "Escolha um material." };
  const supabase = await createClient();
  const [{ data: doubt }, { data: material }] = await Promise.all([
    supabase.from("saved_doubts").select("id, question_id, question, answer").eq("id", doubtId).maybeSingle(),
    supabase.from("materials").select("id, title, kind, global_id").eq("id", materialId).eq("owner_id", user.id).maybeSingle(),
  ]);
  if (!doubt) return { error: "Dúvida não encontrada." };
  if (!material || (material.kind !== "markdown" && material.kind !== "note")) return { error: "Escolha um material de texto ou uma anotação sua." };
  const text = doubtAppendText(doubt, `/questoes/${doubt.question_id}`);

  if (material.global_id) {
    try {
      await requestGlobalAddition(material.global_id, "user", `Dúvida sobre uma questão: ${doubt.question}`, text, null);
    } catch {
      return { error: GENERIC_ERROR };
    }
    return {
      kind: "request",
      message: `“${material.title}” é um material compartilhado: o acréscimo foi enviado para o administrador aprovar.`,
    };
  }

  try {
    const proposalId = await createProposal(
      null,
      "material_append",
      `Acrescentar a dúvida a “${material.title}”`,
      "Explicação da IA salva como dúvida, no fim do material. Nada do que já está lá muda.",
      { materialId: material.id, materialTitle: material.title, afterSection: null, text },
    );
    return { kind: "proposal", proposalId, materialTitle: material.title, text };
  } catch (error) {
    return { error: error instanceof ProposalError ? error.message : GENERIC_ERROR };
  }
}

export type DecideResult = { error?: string; message?: string; href?: string; status?: "accepted" | "rejected" };

export async function decideDoubtProposal(proposalId: string, accept: boolean): Promise<DecideResult> {
  const user = await requireUser();
  if (!isUuid(proposalId)) return { error: "Proposta não encontrada." };
  try {
    if (accept) {
      const result = await acceptProposal(proposalId, user.id);
      revalidatePath("/materiais", "layout");
      return { status: "accepted", message: result.message, href: result.href };
    }
    await rejectProposal(proposalId);
    return { status: "rejected", message: "Proposta recusada. O material não mudou." };
  } catch (error) {
    return { error: error instanceof ProposalError ? error.message : "Não deu para decidir a proposta." };
  }
}
