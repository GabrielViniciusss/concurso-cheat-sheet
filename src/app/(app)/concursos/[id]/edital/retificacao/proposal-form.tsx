"use client";

import { useActionState, useRef } from "react";
import { FormMessage, SubmitButton, TextareaField } from "@/components/forms";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";

export type ProposalGroup = { title: string; items: { id: string; text: string; checked: boolean }[] };

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  groups: ProposalGroup[];
  note: string | null;
};

// Nothing changes until the person submits: each line is a change the AI read in the new PDF.
export function ProposalForm({ action, groups, note }: Props) {
  const [state, formAction] = useActionState(action, {});
  const formRef = useRef<HTMLFormElement>(null);
  const total = groups.reduce((sum, g) => sum + g.items.length, 0);

  const setAll = (checked: boolean) => {
    formRef.current?.querySelectorAll<HTMLInputElement>('input[name="change"]').forEach((input) => {
      input.checked = checked;
    });
  };

  return (
    <form ref={formRef} action={formAction} className="grid gap-5" noValidate>
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-muted-foreground">
          {total === 1 ? "1 mudança encontrada." : `${total} mudanças encontradas.`} Desmarque o que não quiser aplicar.
        </p>
        <Button type="button" variant="outline" size="sm" className="min-h-10" onClick={() => setAll(true)}>
          Marcar todas
        </Button>
        <Button type="button" variant="outline" size="sm" className="min-h-10" onClick={() => setAll(false)}>
          Desmarcar todas
        </Button>
      </div>

      {groups.map((group) => (
        <fieldset key={group.title} className="grid gap-1 rounded-lg border p-4">
          <legend className="px-1 font-semibold">{group.title}</legend>
          {group.items.map((item) => (
            <label key={item.id} className="flex min-h-10 items-start gap-3 rounded-md px-1 py-2 text-[0.95rem] hover:bg-muted/60">
              <input type="checkbox" name="change" value={item.id} defaultChecked={item.checked} className="mt-1 size-4 shrink-0 accent-primary" />
              <span className="break-words">{item.text}</span>
            </label>
          ))}
        </fieldset>
      ))}

      <TextareaField
        label="O que mudou (opcional)"
        name="note"
        id="proposal-note"
        rows={3}
        maxLength={2000}
        defaultValue={note ?? ""}
        hint="Aparece para quem estuda este concurso, junto com a lista de mudanças."
        errors={state.fieldErrors?.note}
      />
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton name="intent" value="concluir" pendingText="Aplicando…">
          Aplicar as marcadas e concluir
        </SubmitButton>
        <SubmitButton name="intent" value="continuar" variant="outline" pendingText="Aplicando…">
          Aplicar e continuar à mão
        </SubmitButton>
      </div>
      <p className="text-sm text-muted-foreground">
        Tópicos retirados que já têm material ou estão no cronograma de alguém não são apagados: saem do conteúdo e ficam
        listados como “retirados do edital”, com as ligações.
      </p>
    </form>
  );
}
