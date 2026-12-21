"use client";

import { useActionState, type ReactNode } from "react";
import { Field, FormMessage, SelectField, SubmitButton } from "@/components/forms";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";
import { SESSION_KINDS, type SessionKind } from "@/lib/schedule/model";

export function SessionForm({ action, title, kind }: { action: (prev: FormState, formData: FormData) => Promise<FormState>; title: string; kind: SessionKind }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-start">
      <div className="sm:col-span-2">
        <FormMessage state={state} />
      </div>
      <Field label="Título" name="title" defaultValue={state.values?.title ?? title} placeholder="Banco de dados · Português" errors={state.fieldErrors?.title} />
      <SelectField label="Tipo" name="kind" defaultValue={state.values?.kind ?? kind} errors={state.fieldErrors?.kind}>
        {(Object.keys(SESSION_KINDS) as SessionKind[]).map((value) => (
          <option key={value} value={value}>
            {SESSION_KINDS[value]}
          </option>
        ))}
      </SelectField>
      <SubmitButton variant="outline" className="justify-self-start" pendingText="Salvando…">
        Salvar dia
      </SubmitButton>
    </form>
  );
}

export function ConfirmDelete({ action, trigger, title, description, icon }: { action: () => Promise<void>; trigger: string; title: string; description: string; icon?: ReactNode }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive">
          {icon}
          {trigger}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <form action={action}>
            <SubmitButton variant="destructive" pendingText="Excluindo…" className="w-full">
              {trigger}
            </SubmitButton>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
