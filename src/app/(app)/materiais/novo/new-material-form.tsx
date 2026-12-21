"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Field, FormMessage, SubmitButton, TextareaField } from "@/components/forms";
import { MarkdownEditor } from "@/components/materials/markdown-editor";
import { PdfUpload } from "@/components/pdf-upload";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";
import type { MaterialKind } from "@/lib/materials/queries";
import { createMaterial } from "../actions";

export function NewMaterialForm({ kind, userId, userExamId, cancelHref }: { kind: MaterialKind; userId: string; userExamId?: string; cancelHref: string }) {
  const [state, formAction] = useActionState<FormState, FormData>(createMaterial, {});
  const [title, setTitle] = useState(state.values?.title ?? "");
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-5" noValidate>
      <input type="hidden" name="kind" value={kind} />
      {userExamId && <input type="hidden" name="userExamId" value={userExamId} />}
      <Field label="Título" name="title" required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} errors={errors.title} />

      {kind === "markdown" && <MarkdownEditor name="content" label="Texto" defaultValue={state.values?.content} errors={errors.content} />}
      {kind === "note" && <TextareaField label="Anotação" name="content" rows={8} defaultValue={state.values?.content} errors={errors.content} hint="Aceita Markdown." />}
      {kind === "link" && (
        <>
          <Field label="Link" name="url" type="url" inputMode="url" required placeholder="https://" defaultValue={state.values?.url} errors={errors.url} />
          <TextareaField label="Observação (opcional)" name="content" rows={3} defaultValue={state.values?.content} errors={errors.content} />
        </>
      )}
      {kind === "pdf" && (
        <PdfUpload
          bucket="materials"
          userId={userId}
          name="filePath"
          sizeName="fileSize"
          label="Arquivo PDF"
          required
          hint="Até 50 MB. O arquivo vai direto do seu navegador para o armazenamento."
          errors={errors.filePath}
          onUploaded={(file) => {
            if (!title.trim()) setTitle(file.name.replace(/\.pdf$/i, "").slice(0, 200));
          }}
        />
      )}

      <FormMessage state={state} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" asChild>
          <Link href={cancelHref}>Cancelar</Link>
        </Button>
        <SubmitButton pendingText="Salvando…">Salvar material</SubmitButton>
      </div>
    </form>
  );
}
