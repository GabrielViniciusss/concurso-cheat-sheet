"use client";

import { useActionState } from "react";
import { PenLine } from "lucide-react";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import type { FormState } from "@/lib/auth/schemas";

export function StartAttempt({ action, hint }: { action: (prev: FormState, formData: FormData) => Promise<FormState>; hint: string }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3">
      <Field
        label="Tempo limite em minutos (opcional)"
        name="limit_minutes"
        inputMode="numeric"
        placeholder="Sem limite"
        defaultValue={state.values?.limit_minutes}
        errors={state.fieldErrors?.limit_minutes}
        hint={hint}
      />
      <FormMessage state={state} />
      <SubmitButton pendingText="Abrindo…" className="justify-self-start">
        <PenLine aria-hidden /> Começar tentativa
      </SubmitButton>
    </form>
  );
}
