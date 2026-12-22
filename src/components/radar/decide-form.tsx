"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, TextareaField } from "@/components/forms";
import type { FormState } from "@/lib/auth/schemas";

export function DecideForm({ action, id }: { action: (state: FormState, formData: FormData) => Promise<FormState>; id: string }) {
  const [state, formAction] = useActionState(action, {});
  if (state.success) return <FormMessage state={state} />;
  return (
    <form action={formAction} className="grid gap-3">
      <TextareaField
        id={`note-${id}`}
        label="Nota para quem pediu"
        name="note"
        maxLength={1000}
        rows={2}
        hint="Obrigatória para recusar: diga o que corrigir."
        defaultValue={state.values?.note ?? ""}
        errors={state.fieldErrors?.note}
      />
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton name="decision" value="approve" pendingText="Salvando…">
          Aprovar e publicar
        </SubmitButton>
        <SubmitButton name="decision" value="reject" variant="outline" pendingText="Salvando…">
          Recusar
        </SubmitButton>
      </div>
    </form>
  );
}
