"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Field, FormMessage, SelectField, SubmitButton, TextareaField } from "@/components/forms";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";
import type { QuestionFormat } from "@/lib/questions/model";

export type ManualDefaults = {
  format: QuestionFormat;
  statement: string;
  options: string[];
  answer: string;
  subject: string;
  topic: string;
  difficulty: string;
  explanation: string;
};

const EMPTY: ManualDefaults = { format: "multiple_choice", statement: "", options: [], answer: "", subject: "", topic: "", difficulty: "", explanation: "" };
const LETTERS = ["A", "B", "C", "D", "E"];

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  subjects: string[];
  defaults?: ManualDefaults;
  cancelHref: string;
  /** Editing keeps the format: answers already given depend on it. */
  lockFormat?: boolean;
};

export function ManualQuestionForm({ action, subjects, defaults = EMPTY, cancelHref, lockFormat }: Props) {
  const [state, formAction] = useActionState<FormState, FormData>(action, {});
  const v = state.values;
  const [format, setFormat] = useState<QuestionFormat>((v?.format as QuestionFormat) ?? defaults.format);
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-5 rounded-xl border bg-card p-4 sm:p-6" noValidate>
      {lockFormat ? (
        <input type="hidden" name="format" value={format} />
      ) : (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Formato</legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["multiple_choice", "Múltipla escolha"],
                ["true_false", "Certo ou errado"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 has-checked:border-primary has-checked:bg-primary/5">
                <input type="radio" name="format" value={value} checked={format === value} onChange={() => setFormat(value)} className="accent-primary" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <TextareaField
        label={format === "true_false" ? "Item (afirmação para julgar)" : "Enunciado"}
        name="statement"
        rows={6}
        required
        defaultValue={v?.statement ?? defaults.statement}
        errors={errors.statement}
        hint="Aceita Markdown, inclusive blocos de código."
      />

      {format === "multiple_choice" && (
        <fieldset className="grid gap-3">
          <legend className="mb-1 text-sm font-medium">Alternativas</legend>
          {LETTERS.map((letter, i) => (
            <TextareaField
              key={letter}
              id={`option-${letter}`}
              label={`${letter})`}
              name="option"
              rows={2}
              defaultValue={v?.[`option${i}`] ?? defaults.options[i] ?? ""}
              hint={i >= 2 ? "Opcional." : undefined}
            />
          ))}
          {errors.options && <p className="text-sm text-destructive">{errors.options[0]}</p>}
        </fieldset>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField label="Gabarito" name="answer" required defaultValue={v?.answer ?? defaults.answer} errors={errors.answer} key={format}>
          <option value="">Escolha</option>
          {(format === "true_false" ? [["C", "Certo"], ["E", "Errado"]] : LETTERS.map((l) => [l, l])).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <SelectField label="Dificuldade" name="difficulty" defaultValue={v?.difficulty ?? defaults.difficulty}>
          <option value="">Não informar</option>
          <option value="1">Fácil</option>
          <option value="2">Média</option>
          <option value="3">Difícil</option>
        </SelectField>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Matéria (opcional)" name="subject" list="manual-subjects" maxLength={160} defaultValue={v?.subject ?? defaults.subject} errors={errors.subject} />
        <Field label="Assunto (opcional)" name="topic" maxLength={300} defaultValue={v?.topic ?? defaults.topic} errors={errors.topic} />
        <datalist id="manual-subjects">
          {subjects.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </div>

      <TextareaField
        label="Explicação (opcional)"
        name="explanation"
        rows={4}
        defaultValue={v?.explanation ?? defaults.explanation}
        errors={errors.explanation}
        hint="Aparece depois de responder."
      />

      <FormMessage state={state} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" asChild>
          <Link href={cancelHref}>Cancelar</Link>
        </Button>
        <SubmitButton pendingText="Salvando…">Salvar questão</SubmitButton>
      </div>
    </form>
  );
}
