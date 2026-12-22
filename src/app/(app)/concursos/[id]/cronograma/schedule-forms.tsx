"use client";

import { useActionState, useState } from "react";
import { Field, FormMessage, SelectField, SubmitButton, TextareaField } from "@/components/forms";
import type { FormState } from "@/lib/auth/schemas";
import { WEEKDAYS } from "@/lib/schedule/preferences";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

export type PreferenceDefaults = { weekdays: number[]; daysOff: string; notes: string };

// Monday first, the way people plan a week.
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

function WeekdayPicker({ selected, errors }: { selected: number[]; errors?: string[] }) {
  return (
    <fieldset className="grid gap-2" aria-describedby={errors?.length ? "weekdays-error" : undefined}>
      <legend className="mb-1 text-sm font-medium">Dias em que você estuda</legend>
      <div className="flex flex-wrap gap-2">
        {WEEK_ORDER.map((day) => (
          <label
            key={day}
            className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border bg-background px-3 text-sm has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
          >
            <input type="checkbox" name="weekdays" value={day} defaultChecked={selected.includes(day)} className="size-4 accent-primary" />
            {WEEKDAYS[day]}
          </label>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">Os outros dias entram como folga.</p>
      {errors?.length ? (
        <p id="weekdays-error" className="text-sm text-destructive">
          {errors[0]}
        </p>
      ) : null}
    </fieldset>
  );
}

function PreferenceFields({ state, defaults }: { state: FormState; defaults: PreferenceDefaults }) {
  const values = state.values;
  return (
    <>
      <WeekdayPicker selected={defaults.weekdays} errors={state.fieldErrors?.weekdays} />
      <Field
        label="Folgas em datas específicas (opcional)"
        name="daysOff"
        defaultValue={values?.daysOff ?? defaults.daysOff}
        placeholder="25/12, 1/1, 16/02"
        hint="Feriados, viagens, plantões. Separe por vírgula."
        errors={state.fieldErrors?.daysOff}
      />
      <TextareaField
        label="Pontos fortes, fracos e prioridades (opcional)"
        name="notes"
        rows={3}
        defaultValue={values?.notes ?? defaults.notes}
        placeholder="Ex.: já estudei Português; tenho dificuldade em Direito Administrativo; quero priorizar TI."
        hint="Fica guardado para você e, mais adiante, para a IA levar em conta ao sugerir o plano."
        errors={state.fieldErrors?.notes}
      />
    </>
  );
}

export function NewScheduleForm({
  action,
  defaults,
  start,
  end,
  topicCount,
  withAi = false,
}: {
  action: Action;
  defaults: PreferenceDefaults;
  start: string;
  end: string;
  topicCount: number;
  withAi?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  const [fill, setFill] = useState(state.values?.fill ?? (topicCount ? (withAi ? "ai" : "edital") : "empty"));
  const values = state.values;

  return (
    <form action={formAction} className="grid max-w-2xl gap-6">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Começa em" name="start" type="date" required defaultValue={values?.start ?? start} errors={state.fieldErrors?.start} />
        <Field label="Termina em" name="end" type="date" required defaultValue={values?.end ?? end} hint="Até um ano." errors={state.fieldErrors?.end} />
      </div>
      <PreferenceFields state={state} defaults={defaults} />

      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">Como começar</legend>
        {withAi && (
          <label className="flex cursor-pointer gap-3 rounded-lg border bg-background p-3 has-checked:border-primary has-checked:bg-primary/10">
            <input type="radio" name="fill" value="ai" checked={fill === "ai"} onChange={() => setFill("ai")} disabled={!topicCount} className="mt-1 size-4 accent-primary" />
            <span className="grid gap-0.5">
              <span className="font-medium">Montar com a IA</span>
              <span className="text-sm text-muted-foreground">
                {topicCount
                  ? "A IA decide a ordem pelo peso na prova e pelas suas observações (pontos fortes e fracos, prioridades, o que já estudou) e propõe o plano. Nada é criado antes de você aceitar."
                  : "Cadastre o conteúdo do edital primeiro para usar esta opção."}
              </span>
            </span>
          </label>
        )}
        <label className="flex cursor-pointer gap-3 rounded-lg border bg-background p-3 has-checked:border-primary has-checked:bg-primary/10">
          <input type="radio" name="fill" value="edital" checked={fill === "edital"} onChange={() => setFill("edital")} disabled={!topicCount} className="mt-1 size-4 accent-primary" />
          <span className="grid gap-0.5">
            <span className="font-medium">Preencher com os tópicos do edital</span>
            <span className="text-sm text-muted-foreground">
              {topicCount
                ? `Distribui os ${topicCount} tópicos pelos dias de estudo, alternando matérias, com as leituras já ligadas a cada tópico. Depois você ajusta à vontade.`
                : "Cadastre o conteúdo do edital primeiro para usar esta opção."}
            </span>
          </span>
        </label>
        <label className="flex cursor-pointer gap-3 rounded-lg border bg-background p-3 has-checked:border-primary has-checked:bg-primary/10">
          <input type="radio" name="fill" value="empty" checked={fill === "empty"} onChange={() => setFill("empty")} className="mt-1 size-4 accent-primary" />
          <span className="grid gap-0.5">
            <span className="font-medium">Começar vazio</span>
            <span className="text-sm text-muted-foreground">Cria os dias de estudo e as folgas; você escreve os temas de cada dia.</span>
          </span>
        </label>
      </fieldset>

      {fill === "edital" || fill === "ai" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Temas por dia" name="blocksPerDay" defaultValue={values?.blocksPerDay ?? "2"} errors={state.fieldErrors?.blocksPerDay}>
            <option value="1">1 tema</option>
            <option value="2">2 temas</option>
            <option value="3">3 temas</option>
          </SelectField>
          <Field
            label="Dias de revisão no fim"
            name="reviewDays"
            type="number"
            min={0}
            max={60}
            defaultValue={values?.reviewDays ?? "5"}
            errors={state.fieldErrors?.reviewDays}
          />
          {fill === "ai" && (
            <label className="flex min-h-10 items-center gap-3 sm:col-span-2">
              <input type="checkbox" name="weeklyMock" defaultChecked={values?.weeklyMock !== ""} className="size-4 accent-primary" />
              <span>Um simulado por semana (no último dia de estudo da semana)</span>
            </label>
          )}
        </div>
      ) : (
        <>
          <input type="hidden" name="blocksPerDay" value="2" />
          <input type="hidden" name="reviewDays" value="0" />
        </>
      )}

      <SubmitButton className="justify-self-start" pendingText={fill === "ai" ? "A IA está montando… (até 2 minutos)" : "Montando…"}>
        {fill === "ai" ? "Pedir o plano à IA" : "Criar cronograma"}
      </SubmitButton>
    </form>
  );
}

export function PreferencesForm({ action, defaults }: { action: Action; defaults: PreferenceDefaults }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="grid max-w-2xl gap-6">
      <FormMessage state={state} />
      <PreferenceFields state={state} defaults={defaults} />
      <p className="text-sm text-muted-foreground">
        Mudar os dias não mexe nos dias que já existem: vale para os dias novos que a reorganização criar.
      </p>
      <SubmitButton className="justify-self-start" pendingText="Salvando…">
        Salvar preferências
      </SubmitButton>
    </form>
  );
}

export function DeleteScheduleForm({ action }: { action: Action }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="grid max-w-md gap-3">
      <FormMessage state={state} />
      <Field label="Digite EXCLUIR para confirmar" name="confirm" autoComplete="off" errors={state.fieldErrors?.confirm} />
      <SubmitButton variant="destructive" className="justify-self-start" pendingText="Excluindo…">
        Excluir cronograma
      </SubmitButton>
    </form>
  );
}

export function AddSessionForm({ action, defaultDate }: { action: Action; defaultDate: string }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3">
      <FormMessage state={state} />
      <Field label="Data" name="date" type="date" required defaultValue={state.values?.date ?? defaultDate} errors={state.fieldErrors?.date} />
      <Field label="Título (opcional)" name="title" defaultValue={state.values?.title ?? ""} errors={state.fieldErrors?.title} />
      <SelectField label="Tipo" name="kind" defaultValue={state.values?.kind ?? "study"} errors={state.fieldErrors?.kind}>
        <option value="study">Estudo</option>
        <option value="review">Revisão</option>
        <option value="mock">Simulado</option>
        <option value="rest">Folga</option>
      </SelectField>
      <SubmitButton variant="outline" className="justify-self-start" pendingText="Adicionando…">
        Adicionar dia
      </SubmitButton>
    </form>
  );
}
