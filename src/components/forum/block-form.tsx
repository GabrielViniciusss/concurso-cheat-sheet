"use client";

import { useActionState, useState } from "react";
import { Ban } from "lucide-react";
import { FormMessage, SubmitButton, TextareaField } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { blockAuthor } from "@/app/(app)/admin/moderacao/actions";
import type { FormState } from "@/lib/auth/schemas";
import { MAX_REASON } from "@/lib/forum/model";

/** "Bloquear autor" with an optional reason (kept for the record; the person is not told). */
export function BlockAuthorForm({ userId, authorName }: { userId: string; authorName: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<FormState, FormData>(blockAuthor.bind(null, userId), {});
  if (state.success) return <FormMessage state={state} />;
  if (!open) {
    return (
      <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setOpen(true)}>
        <Ban aria-hidden /> Bloquear autor
      </Button>
    );
  }
  return (
    <form action={action} className="grid w-full gap-3 rounded-lg border border-dashed p-3">
      <TextareaField
        id={`block-${userId}`}
        label={`Bloquear ${authorName} no fórum`}
        name="reason"
        rows={2}
        maxLength={MAX_REASON}
        errors={state.fieldErrors?.reason}
        hint="Motivo (opcional), só para a moderação. A pessoa continua lendo, mas não publica mais."
      />
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton variant="destructive" pendingText="Bloqueando…">
          Bloquear
        </SubmitButton>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
