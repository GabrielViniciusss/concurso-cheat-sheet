"use client";

import { useActionState } from "react";
import { Trash2 } from "lucide-react";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import type { FormState } from "@/lib/auth/schemas";

export function DeleteExamForm({ action, title }: { action: (state: FormState, data: FormData) => Promise<FormState>; title: string }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <section aria-labelledby="excluir-concurso" className="rounded-xl border border-destructive/40 bg-card p-5 sm:p-6">
      <h2 id="excluir-concurso" className="text-xl font-semibold">
        Excluir concurso
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Apaga “{title}”, o edital cadastrado e tudo o que for deste concurso. Seus materiais continuam na biblioteca.
        Não dá para desfazer.
      </p>
      <form action={formAction} className="mt-5 grid gap-4">
        <Field label="Digite EXCLUIR para confirmar" name="confirm" autoComplete="off" errors={state.fieldErrors?.confirm} />
        <FormMessage state={state} />
        <SubmitButton variant="destructive" className="justify-self-start" pendingText="Excluindo…">
          <Trash2 aria-hidden /> Excluir concurso
        </SubmitButton>
      </form>
    </section>
  );
}
