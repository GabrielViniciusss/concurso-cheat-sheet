"use client";

import { useActionState, useId } from "react";
import { FormMessage, SelectField, SubmitButton, TextareaField } from "@/components/forms";
import { saveQuestion } from "@/app/(app)/questoes/provas/actions";
import type { FormState } from "@/lib/auth/schemas";
import { unescapeMarkdown, type QuestionFormat, type QuestionStatus } from "@/lib/questions/model";

type Props = {
  questionId: string;
  examId: string;
  format: QuestionFormat;
  statement: string;
  options: string[];
  answer: string | null;
  status: QuestionStatus;
  statusNote: string | null;
};

export function EditQuestionForm({ questionId, examId, format, statement, options, answer, status, statusNote }: Props) {
  const [state, action] = useActionState<FormState, FormData>(saveQuestion.bind(null, questionId, examId), {});
  const errors = state.fieldErrors ?? {};
  const letters = format === "true_false" ? [] : ["A", "B", "C", "D", "E"];
  const uid = useId();
  return (
    <form action={action} className="grid gap-4">
      <TextareaField id={`${uid}-statement`} label="Enunciado" name="statement" rows={6} defaultValue={unescapeMarkdown(statement)} errors={errors.statement} hint="Texto como está na prova." />
      {letters.map((letter, i) => (
        <TextareaField key={letter} id={`${uid}-option-${letter}`} label={`Alternativa ${letter}`} name="option" rows={2} defaultValue={unescapeMarkdown(options[i] ?? "")} />
      ))}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField id={`${uid}-answer`} label="Gabarito" name="answer" defaultValue={answer ?? ""} errors={errors.answer}>
          <option value="">Sem gabarito</option>
          {(format === "true_false" ? [["C", "Certo"], ["E", "Errado"]] : letters.map((l) => [l, l])).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <SelectField id={`${uid}-status`} label="Situação" name="status" defaultValue={status}>
          <option value="valid">Válida</option>
          <option value="annulled">Anulada</option>
          <option value="outdated">Possivelmente desatualizada</option>
        </SelectField>
      </div>
      <TextareaField id={`${uid}-note`} label="Motivo da situação (opcional)" name="statusNote" rows={2} defaultValue={statusNote ?? ""} errors={errors.statusNote} />
      <FormMessage state={state} />
      <SubmitButton pendingText="Salvando…">Salvar questão</SubmitButton>
    </form>
  );
}
