"use client";

import { useActionState } from "react";
import { BookmarkPlus } from "lucide-react";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import type { FormState } from "@/lib/auth/schemas";

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

/** "Salvar este filtro": the current search params under a name, optionally with a notice for new concursos. */
export function SaveFilterForm({ action, filterParams, suggestedName }: { action: Action; filterParams: string; suggestedName: string }) {
  const [state, formAction] = useActionState(action, {});
  if (state.success) return <FormMessage state={state} />;
  return (
    <details className="group rounded-lg border bg-background" open={Boolean(state.error || state.fieldErrors)}>
      <summary className="flex min-h-10 cursor-pointer items-center gap-2 px-3 text-sm font-medium">
        <BookmarkPlus className="size-4" aria-hidden />
        Salvar este filtro
      </summary>
      <form action={formAction} className="grid gap-3 border-t p-3">
        <input type="hidden" name="filter" value={filterParams} />
        <Field
          label="Nome"
          name="name"
          maxLength={80}
          required
          defaultValue={state.values?.name ?? suggestedName}
          errors={state.fieldErrors?.name}
        />
        <label className="flex min-h-10 items-start gap-2 text-sm">
          <input type="checkbox" name="notify" defaultChecked className="mt-0.5 size-4 accent-primary" />
          Me avisar quando aparecer concurso novo com este filtro
        </label>
        <FormMessage state={state} />
        <SubmitButton variant="outline" className="justify-self-start" pendingText="Salvando…">
          Salvar filtro
        </SubmitButton>
      </form>
    </details>
  );
}
