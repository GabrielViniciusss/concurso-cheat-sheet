"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { MAX_MESSAGE, sendChatMessage } from "@/lib/chat/send";
import { isUuid } from "@/lib/exams/queries";
import { acceptProposal, ProposalError, rejectProposal } from "@/lib/proposals/apply";
import { createClient } from "@/lib/supabase/server";

export type ChatFormState = { error?: string; text?: string; sentAt?: number };
export type ProposalState = { error?: string; message?: string; href?: string };

export async function sendMessage(userExamId: string, _prev: ChatFormState, formData: FormData): Promise<ChatFormState> {
  const user = await requireUser();
  const text = String(formData.get("message") ?? "").trim();
  if (!isUuid(userExamId)) return { error: "Concurso não encontrado." };
  if (!text) return { error: "Escreva uma mensagem." };
  if (text.length > MAX_MESSAGE) return { error: `A mensagem passou de ${MAX_MESSAGE} caracteres.`, text };
  const result = await sendChatMessage(user, userExamId, text);
  revalidatePath(`/concursos/${userExamId}/chat`);
  return result.ok ? { sentAt: Date.now() } : { error: result.error, text };
}

function refreshAfter(userExamId: string) {
  revalidatePath(`/concursos/${userExamId}`, "layout");
  revalidatePath("/inicio");
  revalidatePath("/materiais", "layout");
  revalidatePath("/questoes", "layout");
}

export async function decideProposal(userExamId: string, proposalId: string, _prev: ProposalState, formData: FormData): Promise<ProposalState> {
  const user = await requireUser();
  if (!isUuid(proposalId)) return { error: "Proposta não encontrada." };
  try {
    if (formData.get("decision") === "accept") {
      const result = await acceptProposal(proposalId, user.id);
      refreshAfter(userExamId);
      return { message: result.message, href: result.href };
    }
    await rejectProposal(proposalId);
    revalidatePath(`/concursos/${userExamId}/chat`);
    return { message: "Proposta recusada. Nada mudou." };
  } catch (error) {
    revalidatePath(`/concursos/${userExamId}/chat`);
    return { error: error instanceof ProposalError ? error.message : "Não deu para decidir a proposta." };
  }
}

export async function clearChat(userExamId: string): Promise<void> {
  await requireUser();
  if (!isUuid(userExamId)) return;
  const supabase = await createClient();
  await supabase.from("chat_messages").delete().eq("user_exam_id", userExamId);
  revalidatePath(`/concursos/${userExamId}/chat`);
}
