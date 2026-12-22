"use client";

import { useActionState, useState } from "react";
import { Field, FormMessage, SelectField, SubmitButton, TextareaField } from "@/components/forms";
import { addToList, reportQuestion, saveNote } from "@/app/(app)/questoes/actions";
import type { FormState } from "@/lib/auth/schemas";

export function NoteForm({ questionId, note }: { questionId: string; note: string | null }) {
  const [state, action] = useActionState<FormState, FormData>(saveNote.bind(null, questionId), {});
  return (
    <form action={action} className="grid gap-3">
      <TextareaField label="Sua anotação" name="note" rows={4} maxLength={4000} defaultValue={note ?? ""} hint="Só você vê." />
      <FormMessage state={state} />
      <SubmitButton variant="outline" pendingText="Salvando…">
        Salvar anotação
      </SubmitButton>
    </form>
  );
}

export function AddToListForm({ questionId, lists }: { questionId: string; lists: { id: string; name: string }[] }) {
  const [state, action] = useActionState<FormState, FormData>(addToList.bind(null, questionId), {});
  const [target, setTarget] = useState(lists[0]?.id ?? "new");
  return (
    <form action={action} className="grid gap-3">
      <SelectField label="Lista" name="listId" value={target} onChange={(e) => setTarget(e.target.value)}>
        {lists.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
        <option value="new">Nova lista…</option>
      </SelectField>
      {target === "new" && <Field label="Nome da nova lista" name="name" maxLength={120} required errors={state.fieldErrors?.name} />}
      <FormMessage state={state} />
      <SubmitButton variant="outline" pendingText="Adicionando…">
        Adicionar à lista
      </SubmitButton>
    </form>
  );
}

export function ReportForm({ questionId }: { questionId: string }) {
  const [state, action] = useActionState<FormState, FormData>(reportQuestion.bind(null, questionId), {});
  if (state.success) return <FormMessage state={state} />;
  return (
    <form action={action} className="grid gap-3">
      <TextareaField
        label="O que está errado?"
        name="reason"
        rows={3}
        maxLength={1000}
        defaultValue={state.values?.reason}
        errors={state.fieldErrors?.reason}
        hint="Gabarito errado, texto cortado, lei que mudou… A questão sai das suas estatísticas e vai para revisão."
      />
      <FormMessage state={state} />
      <SubmitButton variant="outline" pendingText="Enviando…">
        Reportar
      </SubmitButton>
    </form>
  );
}
