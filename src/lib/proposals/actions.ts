"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import type { ProposalState } from "@/components/proposals/proposal-card";
import { isUuid } from "@/lib/exams/queries";
import { acceptProposal, ProposalError, rejectProposal } from "./apply";

// Aceitar / Recusar from anywhere outside the chat; `paths` are the pages to refresh afterwards.
export async function decideProposalAt(paths: string[], proposalId: string, _prev: ProposalState, formData: FormData): Promise<ProposalState> {
  const user = await requireUser();
  if (!isUuid(proposalId)) return { error: "Proposta não encontrada." };
  const refresh = () => {
    for (const path of paths.filter((p) => p.startsWith("/")).slice(0, 5)) revalidatePath(path, "layout");
  };
  try {
    if (formData.get("decision") === "accept") {
      const result = await acceptProposal(proposalId, user.id);
      refresh();
      return { message: result.message, href: result.href };
    }
    await rejectProposal(proposalId);
    refresh();
    return { message: "Proposta recusada. Nada mudou." };
  } catch (error) {
    refresh();
    return { error: error instanceof ProposalError ? error.message : "Não deu para decidir a proposta." };
  }
}
