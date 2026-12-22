"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import { MarkdownEditor } from "@/components/materials/markdown-editor";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";
import { RubricEditor } from "./rubric-editor";

export type PromptDefaults = {
  title: string;
  statement: string;
  minLines: number | null;
  maxLines: number | null;
  maxScore: number | null;
  rubric: { criterio: string; pontos: number; descricao: string }[];
};

function rubricFromEcho(value: string | undefined) {
  if (!value) return null;
  try {
    const rows = JSON.parse(value);
    return Array.isArray(rows) ? (rows as { criterio: string; pontos: string; descricao: string }[]) : null;
  } catch {
    return null;
  }
}

const str = (n: number | null) => (n === null ? "" : String(n));

// New theme and edit theme: title, command in Markdown, limits and the espelho.
export function PromptForm({
  action,
  defaults,
  submitLabel,
  cancelHref,
  rulesHint,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  defaults: PromptDefaults;
  submitLabel: string;
  cancelHref: string;
  rulesHint?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const errors = state.fieldErrors ?? {};
  const v = state.values;
  const [maxScore, setMaxScore] = useState(v?.max_score ?? str(defaults.maxScore));

  return (
    <form action={formAction} className="grid gap-6" noValidate>
      <Field label="Título" name="title" required maxLength={200} defaultValue={v?.title ?? defaults.title} errors={errors.title} placeholder="Ex.: Controle externo da administração pública" />
      <MarkdownEditor name="statement" label="Comando e textos de apoio" defaultValue={v?.statement ?? defaults.statement} errors={errors.statement} minRows={10} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Mínimo de linhas" name="min_lines" inputMode="numeric" defaultValue={v?.min_lines ?? str(defaults.minLines)} errors={errors.min_lines} />
        <Field label="Máximo de linhas" name="max_lines" inputMode="numeric" defaultValue={v?.max_lines ?? str(defaults.maxLines)} errors={errors.max_lines} />
        <Field label="Nota máxima" name="max_score" inputMode="decimal" value={maxScore} onChange={(e) => setMaxScore(e.target.value)} errors={errors.max_score} />
      </div>
      {rulesHint && <p className="-mt-3 text-sm text-muted-foreground">{rulesHint}</p>}
      <RubricEditor name="rubric" initial={rubricFromEcho(v?.rubric) ?? defaults.rubric} maxScore={maxScore} errors={errors.rubric} />
      <FormMessage state={state} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" asChild>
          <Link href={cancelHref}>Cancelar</Link>
        </Button>
        <SubmitButton pendingText="Salvando…">{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
