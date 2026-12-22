"use client";

import Link from "next/link";
import { useActionState, useTransition } from "react";
import { BookmarkPlus, ListPlus, X } from "lucide-react";
import { Field, FormMessage, SelectField, SubmitButton } from "@/components/forms";
import { createListFromFilter, deleteFilter, saveFilter } from "@/app/(app)/questoes/actions";
import type { FormState } from "@/lib/auth/schemas";

type Props = {
  filter: string;
  suggestedName: string;
  total: number;
  userExamId?: string;
  scopeSubjects?: string[];
  scopeBanca?: string;
  saved: { id: string; name: string; href: string }[];
  canSave: boolean;
};

const SIZES = [10, 20, 30, 50, 100, 200];

export function BankActions({ filter, suggestedName, total, userExamId, scopeSubjects, scopeBanca, saved, canSave }: Props) {
  const [listState, listAction] = useActionState<FormState, FormData>(createListFromFilter, {});
  const [saveState, saveAction] = useActionState<FormState, FormData>(saveFilter, {});
  const [, startTransition] = useTransition();
  const sizes = SIZES.filter((n) => n < total).concat(total <= 200 ? [total] : []);

  return (
    <div className="grid gap-3">
      {saved.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Filtros salvos">
          {saved.map((s) => (
            <li key={s.id} className="inline-flex items-center rounded-full border bg-card text-sm">
              <Link href={s.href} className="inline-flex min-h-10 items-center px-3 hover:underline">
                {s.name}
              </Link>
              <button
                type="button"
                className="grid size-10 place-items-center rounded-full text-muted-foreground hover:text-foreground"
                aria-label={`Apagar o filtro ${s.name}`}
                onClick={() => startTransition(() => deleteFilter(s.id))}
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {total > 0 && (
        <details className="rounded-xl border bg-card">
          <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-medium">
            <ListPlus className="size-4.5 text-primary" aria-hidden /> Criar uma lista com estas questões
          </summary>
          <form action={listAction} className="grid gap-4 border-t p-4 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
            <input type="hidden" name="filter" value={filter} />
            {userExamId && <input type="hidden" name="userExamId" value={userExamId} />}
            {scopeSubjects?.map((id) => <input key={id} type="hidden" name="scopeSubject" value={id} />)}
            {scopeBanca && <input type="hidden" name="scopeBanca" value={scopeBanca} />}
            <Field label="Nome da lista" name="name" defaultValue={suggestedName} maxLength={120} required errors={listState.fieldErrors?.name} />
            <SelectField label="Quantas" name="size" defaultValue={String(Math.min(total, 20))}>
              {sizes.map((n) => (
                <option key={n} value={n}>
                  {n === total ? `Todas (${n})` : n}
                </option>
              ))}
            </SelectField>
            <SubmitButton pendingText="Criando…">Criar lista</SubmitButton>
            <div className="sm:col-span-3">
              <FormMessage state={listState} />
            </div>
          </form>
        </details>
      )}

      {canSave && (
        <form action={saveAction} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="filter" value={filter} />
          <input type="hidden" name="name" value={suggestedName} />
          {userExamId && <input type="hidden" name="userExamId" value={userExamId} />}
          <SubmitButton variant="outline" size="sm" pendingText="Salvando…">
            <BookmarkPlus aria-hidden /> Salvar este filtro
          </SubmitButton>
          {saveState.success && <span role="status" className="text-sm text-success">{saveState.success}</span>}
          {saveState.error && <span role="alert" className="text-sm text-destructive">{saveState.error}</span>}
        </form>
      )}
    </div>
  );
}
