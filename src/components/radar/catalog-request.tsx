"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, TextareaField } from "@/components/forms";
import type { FormState } from "@/lib/auth/schemas";

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

export function CatalogRequestForm({ action }: { action: Action }) {
  const [state, formAction] = useActionState(action, {});
  if (state.success) return <FormMessage state={state} />;
  return (
    <form action={formAction} className="grid gap-3">
      <TextareaField
        label="Recado para a administração (opcional)"
        name="note"
        maxLength={1000}
        rows={3}
        placeholder="Ex.: dados conferidos com o edital publicado no site da banca."
        defaultValue={state.values?.note ?? ""}
        errors={state.fieldErrors?.note}
      />
      <FormMessage state={state} />
      <SubmitButton variant="outline" className="justify-self-start" pendingText="Enviando…">
        Sugerir para o catálogo
      </SubmitButton>
    </form>
  );
}

export function WithdrawRequestForm({ action }: { action: Action }) {
  const [state, formAction] = useActionState(action, {});
  if (state.success) return <FormMessage state={state} />;
  return (
    <form action={formAction} className="grid gap-3">
      <FormMessage state={state} />
      <SubmitButton variant="ghost" className="justify-self-start" pendingText="Retirando…">
        Retirar o pedido
      </SubmitButton>
    </form>
  );
}
