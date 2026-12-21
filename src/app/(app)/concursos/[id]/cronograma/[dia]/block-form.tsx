"use client";

import { useActionState, useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { Field, FormMessage, SubmitButton, TextareaField } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import type { FormState } from "@/lib/auth/schemas";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

export type MaterialOption = { id: string; title: string; linked: boolean };
export type TopicOption = { id: string; discipline: string; text: string; materials: { id: string; sections: string | null }[] };
export type ReadingValue = { materialId: string; sections: string; note: string };
export type BlockValue = {
  discipline: string;
  title: string;
  focus: string;
  readings: ReadingValue[];
  topicIds: string[];
};

export const EMPTY_BLOCK: BlockValue = { discipline: "", title: "", focus: "", readings: [], topicIds: [] };

function Readings({ readings, setReadings, materials, errors }: { readings: ReadingValue[]; setReadings: (next: ReadingValue[]) => void; materials: MaterialOption[]; errors?: string[] }) {
  const id = useId();
  const linked = materials.filter((material) => material.linked);
  const others = materials.filter((material) => !material.linked);
  const update = (index: number, patch: Partial<ReadingValue>) => setReadings(readings.map((reading, i) => (i === index ? { ...reading, ...patch } : reading)));

  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 text-sm font-medium">Leituras</legend>
      {materials.length === 0 && <p className="text-sm text-muted-foreground">Sua biblioteca está vazia. Crie um material para indicar leituras.</p>}
      {readings.map((reading, index) => (
        <div key={index} className="grid gap-2 rounded-lg border bg-background p-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-m${index}`}>Material</Label>
            <NativeSelect id={`${id}-m${index}`} value={reading.materialId} onChange={(event) => update(index, { materialId: event.target.value })}>
              <option value="">Escolha…</option>
              {linked.length > 0 && (
                <optgroup label="Deste concurso">
                  {linked.map((material) => (
                    <option key={material.id} value={material.id}>
                      {material.title}
                    </option>
                  ))}
                </optgroup>
              )}
              {others.length > 0 && (
                <optgroup label="Outros da biblioteca">
                  {others.map((material) => (
                    <option key={material.id} value={material.id}>
                      {material.title}
                    </option>
                  ))}
                </optgroup>
              )}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-s${index}`}>Seções</Label>
            <Input id={`${id}-s${index}`} value={reading.sections} placeholder="1, 3-5" onChange={(event) => update(index, { sections: event.target.value })} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor={`${id}-n${index}`}>Observação (opcional)</Label>
            <div className="flex gap-2">
              <Input id={`${id}-n${index}`} value={reading.note} placeholder="O foco é a seção 5." onChange={(event) => update(index, { note: event.target.value })} />
              <Button type="button" variant="ghost" size="icon" aria-label={`Remover leitura ${index + 1}`} onClick={() => setReadings(readings.filter((_, i) => i !== index))}>
                <X aria-hidden />
              </Button>
            </div>
          </div>
        </div>
      ))}
      {errors?.length ? <p className="text-sm text-destructive">{errors[0]}</p> : null}
      {materials.length > 0 && readings.length < 10 && (
        <Button type="button" variant="outline" className="justify-self-start" onClick={() => setReadings([...readings, { materialId: "", sections: "", note: "" }])}>
          <Plus aria-hidden /> Adicionar leitura
        </Button>
      )}
      <p className="text-sm text-muted-foreground">Seções vazias = o material inteiro. Os números são os do índice do material.</p>
    </fieldset>
  );
}

function Topics({ topics, selected, toggle, discipline }: { topics: TopicOption[]; selected: string[]; toggle: (topic: TopicOption, on: boolean) => void; discipline: string }) {
  if (topics.length === 0) return null;
  const groups = new Map<string, TopicOption[]>();
  for (const topic of topics) groups.set(topic.discipline, [...(groups.get(topic.discipline) ?? []), topic]);
  const ordered = [...groups].sort(([a], [b]) => Number(b === discipline) - Number(a === discipline));
  return (
    <details className="rounded-lg border bg-background" open={selected.length > 0 || undefined}>
      <summary className="flex min-h-10 cursor-pointer items-center px-3 text-sm font-medium">
        Tópicos do edital {selected.length > 0 && <span className="ml-1 text-muted-foreground">({selected.length} marcados)</span>}
      </summary>
      <div className="grid max-h-80 gap-4 overflow-auto border-t p-3">
        {ordered.map(([name, items]) => (
          <fieldset key={name} className="grid gap-1">
            <legend className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{name}</legend>
            {items.map((topic) => (
              <label key={topic.id} className="flex min-h-9 cursor-pointer items-start gap-2 rounded-md px-1 py-1 text-sm hover:bg-muted">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                  checked={selected.includes(topic.id)}
                  onChange={(event) => toggle(topic, event.target.checked)}
                />
                <span>{topic.text}</span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <p className="border-t px-3 py-2 text-xs text-muted-foreground">Ao marcar um tópico, os materiais ligados a ele entram nas leituras.</p>
    </details>
  );
}

type FieldsProps = {
  state: FormState;
  initial: BlockValue;
  materials: MaterialOption[];
  topics: TopicOption[];
  disciplines: string[];
};

function BlockFields({ state, initial, materials, topics, disciplines }: FieldsProps) {
  const [readings, setReadings] = useState(initial.readings);
  const [topicIds, setTopicIds] = useState(initial.topicIds);
  const [discipline, setDiscipline] = useState(state.values?.discipline ?? initial.discipline);
  const id = useId();
  const listId = `${id}-disciplinas`;
  const values = state.values;

  function toggleTopic(topic: TopicOption, on: boolean) {
    setTopicIds(on ? [...topicIds, topic.id] : topicIds.filter((id) => id !== topic.id));
    if (!on) return;
    if (!discipline) setDiscipline(topic.discipline);
    const missing = topic.materials.filter((link) => !readings.some((reading) => reading.materialId === link.id));
    if (missing.length) setReadings([...readings, ...missing.map((link) => ({ materialId: link.id, sections: link.sections ?? "", note: "" }))]);
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id={`${id}-materia`}
          label="Matéria"
          name="discipline"
          required
          list={listId}
          value={discipline}
          onChange={(event) => setDiscipline(event.target.value)}
          errors={state.fieldErrors?.discipline}
        />
        <datalist id={listId}>
          {disciplines.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <Field id={`${id}-titulo`} label="Título" name="title" required defaultValue={values?.title ?? initial.title} placeholder="SQL I" errors={state.fieldErrors?.title} />
      </div>
      <TextareaField
        id={`${id}-foco`}
        label="No que focar (opcional)"
        name="focus"
        rows={2}
        defaultValue={values?.focus ?? initial.focus}
        placeholder="SELECT, joins, subconsulta correlacionada, EXISTS, GROUP BY e HAVING."
        errors={state.fieldErrors?.focus}
      />
      <Topics topics={topics} selected={topicIds} toggle={toggleTopic} discipline={discipline} />
      <Readings readings={readings} setReadings={setReadings} materials={materials} errors={state.fieldErrors?.readings} />
      <input type="hidden" name="readings" value={JSON.stringify(readings)} />
      {topicIds.map((topicId) => (
        <input key={topicId} type="hidden" name="topicIds" value={topicId} />
      ))}
    </>
  );
}

export function BlockForm({
  action,
  submitLabel,
  resetOnSuccess = false,
  ...fields
}: Omit<FieldsProps, "state"> & { action: Action; submitLabel: string; resetOnSuccess?: boolean }) {
  // A new block clears its fields after it is added, ready for the next one.
  const [version, setVersion] = useState(0);
  const [state, formAction] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await action(prev, formData);
    if (resetOnSuccess && result.success) setVersion((value) => value + 1);
    return result;
  }, {});

  return (
    <form action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      <BlockFields key={version} state={resetOnSuccess && state.success ? {} : state} {...fields} />
      <SubmitButton className="justify-self-start" pendingText="Salvando…">
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
