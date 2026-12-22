"use client";

import { useActionState } from "react";
import { Field, FormMessage, SelectField, SubmitButton } from "@/components/forms";
import type { FormState } from "@/lib/auth/schemas";
import { scheduleList } from "../../actions";

export function ScheduleListForm({ listId, targets, today, current }: { listId: string; targets: { userExamId: string; title: string }[]; today: string; current: string | null }) {
  const [state, action] = useActionState<FormState, FormData>(scheduleList.bind(null, listId), {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-[1fr_11rem_auto] sm:items-end">
      <SelectField label="Concurso" name="userExamId" defaultValue={current ?? targets[0]?.userExamId}>
        {targets.map((t) => (
          <option key={t.userExamId} value={t.userExamId}>
            {t.title}
          </option>
        ))}
      </SelectField>
      <Field label="Dia" name="date" type="date" defaultValue={today} required errors={state.fieldErrors?.date} />
      <SubmitButton variant="outline" pendingText="Pondo…">
        Pôr no cronograma
      </SubmitButton>
      <div className="sm:col-span-3">
        <FormMessage state={state} />
      </div>
    </form>
  );
}
