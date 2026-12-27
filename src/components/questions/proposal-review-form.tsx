"use client";

import { useActionState } from "react";
import { Check, X } from "lucide-react";
import { FormMessage, SubmitButton } from "@/components/forms";
import type { FormState } from "@/lib/auth/schemas";

/** "Aceitar no banco" / "Recusar" for a proposed question (decision 0016); the message says what happened. */
export function ProposalReviewForm({ action }: { action: (prev: FormState, formData: FormData) => Promise<FormState> }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3">
      <FormMessage state={state} />
      {!state.success && (
        <div className="flex flex-wrap gap-2">
          <SubmitButton name="decision" value="accept" pendingText="Salvando…">
            <Check aria-hidden /> Aceitar no banco
          </SubmitButton>
          <SubmitButton name="decision" value="reject" variant="outline" pendingText="Salvando…">
            <X aria-hidden /> Recusar
          </SubmitButton>
        </div>
      )}
    </form>
  );
}
