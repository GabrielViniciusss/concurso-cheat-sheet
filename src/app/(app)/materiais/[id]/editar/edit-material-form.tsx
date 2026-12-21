"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Field, FormMessage, SubmitButton, TextareaField } from "@/components/forms";
import { MarkdownEditor } from "@/components/materials/markdown-editor";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";
import type { MaterialKind } from "@/lib/materials/queries";

type Props = {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  kind: MaterialKind;
  title: string;
  content: string | null;
  url: string | null;
  cancelHref: string;
};

export function EditMaterialForm({ action, kind, title, content, url, cancelHref }: Props) {
  const [state, formAction] = useActionState(action, {});
  const errors = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="grid gap-5" noValidate>
      <Field label="Título" name="title" required maxLength={200} defaultValue={state.values?.title ?? title} errors={errors.title} />
      {kind === "markdown" && <MarkdownEditor name="content" label="Texto" defaultValue={state.values?.content ?? content ?? ""} errors={errors.content} />}
      {kind === "note" && <TextareaField label="Anotação" name="content" rows={10} defaultValue={state.values?.content ?? content ?? ""} errors={errors.content} />}
      {kind === "link" && (
        <>
          <Field label="Link" name="url" type="url" required defaultValue={state.values?.url ?? url ?? ""} errors={errors.url} />
          <TextareaField label="Observação" name="content" rows={3} defaultValue={state.values?.content ?? content ?? ""} errors={errors.content} />
        </>
      )}
      {kind === "pdf" && <p className="text-sm text-muted-foreground">Para trocar o arquivo, crie um material novo com o PDF atualizado.</p>}
      {(kind === "markdown" || kind === "note") && (
        <p className="text-sm text-muted-foreground">Cada vez que você salva, a versão anterior fica no histórico e dá para voltar a ela.</p>
      )}
      <FormMessage state={state} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" asChild>
          <Link href={cancelHref}>Cancelar</Link>
        </Button>
        <SubmitButton pendingText="Salvando…">Salvar</SubmitButton>
      </div>
    </form>
  );
}
