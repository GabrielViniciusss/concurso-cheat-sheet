"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, SelectField, SubmitButton } from "@/components/forms";
import { classifyQuestions } from "@/app/(app)/questoes/provas/actions";
import type { FormState } from "@/lib/auth/schemas";

export const CLASSIFY_FORM = "classify-form";

function selectAll(value: boolean, onlyUnclassified = false) {
  document.querySelectorAll<HTMLInputElement>(`input[form="${CLASSIFY_FORM}"][name="ids"]`).forEach((box) => {
    if (box.closest("[hidden]")) return;
    box.checked = onlyUnclassified ? value && box.dataset.classified !== "1" : value;
  });
}

/**
 * Bulk classification: the checkboxes beside each question belong to this form through the `form` attribute, so the
 * list can stay server-rendered.
 */
export function ClassifyForm({ examId, subjects }: { examId: string | null; subjects: string[] }) {
  const [state, action] = useActionState<FormState, FormData>(classifyQuestions.bind(null, examId), {});
  return (
    <form id={CLASSIFY_FORM} action={action} className="grid gap-4 rounded-xl border bg-card p-4">
      <div className="grid gap-1">
        <h2 className="font-semibold">Classificar em lote</h2>
        <p className="text-sm text-muted-foreground">Marque as questões na lista e dê matéria, assunto e dificuldade de uma vez.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => selectAll(true)}>
          Marcar todas
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => selectAll(true, true)}>
          Só as sem matéria
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => selectAll(false)}>
          Desmarcar
        </Button>
      </div>
      <Field label="Matéria" name="subject" list="subject-names" maxLength={160} placeholder="Ex.: Direito Administrativo" hint="Em branco mantém a atual." />
      <datalist id="subject-names">
        {subjects.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <Field label="Assunto (opcional)" name="topic" maxLength={300} placeholder="Ex.: Licitações" />
      <SelectField label="Dificuldade" name="difficulty" defaultValue="keep">
        <option value="keep">Manter</option>
        <option value="1">Fácil</option>
        <option value="2">Média</option>
        <option value="3">Difícil</option>
        <option value="">Sem dificuldade</option>
      </SelectField>
      <FormMessage state={state} />
      <SubmitButton pendingText="Classificando…">Classificar marcadas</SubmitButton>
    </form>
  );
}
