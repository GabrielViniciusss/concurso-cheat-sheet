"use client";

import { useActionState, useState } from "react";
import { Pencil } from "lucide-react";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";
import { renameList } from "../../actions";

export function RenameList({ listId, name }: { listId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<FormState, FormData>(renameList.bind(null, listId), {});
  if (!open) {
    return (
      <Button variant="ghost" onClick={() => setOpen(true)}>
        <Pencil aria-hidden /> Renomear
      </Button>
    );
  }
  return (
    <form action={action} className="flex w-full flex-wrap items-end gap-2">
      <Field label="Nome da lista" name="name" defaultValue={name} maxLength={120} required autoFocus errors={state.fieldErrors?.name} className="min-w-60 flex-1" />
      <SubmitButton pendingText="Salvando…">Salvar</SubmitButton>
      <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
        Cancelar
      </Button>
      <FormMessage state={state} />
    </form>
  );
}
