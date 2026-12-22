"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, TextareaField } from "@/components/forms";
import type { FormState } from "@/lib/auth/schemas";

/** Typed or pasted official key of an answer sheet; saving regrades the simulado. */
export function KeyForm({ action, initial, count }: { action: (prev: FormState, formData: FormData) => Promise<FormState>; initial: string; count: number }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3">
      <TextareaField
        label="Gabarito oficial"
        name="key"
        rows={4}
        defaultValue={state.values?.key ?? initial}
        errors={state.fieldErrors?.key}
        hint={`As ${count} respostas em ordem (“CEECE…” ou “ABDCE…”), ou numeradas (“1 C”, “2-E”, “3) A”). X ou “anulada” para questão anulada.`}
      />
      <FormMessage state={state} />
      <div>
        <SubmitButton pendingText="Corrigindo…">Salvar gabarito e corrigir</SubmitButton>
      </div>
    </form>
  );
}
