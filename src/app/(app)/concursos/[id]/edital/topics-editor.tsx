"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { FormMessage, SubmitButton } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/auth/schemas";
import { splitTopicLines } from "@/lib/exams/topics";

type Group = { discipline: string; text: string };

export function TopicsEditor({
  groups: initial,
  action,
  onDone,
}: {
  groups: { discipline: string; topics: string[] }[];
  action: (state: FormState, data: FormData) => Promise<FormState>;
  onDone?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const [groups, setGroups] = useState<Group[]>(() =>
    initial.length ? initial.map((group) => ({ discipline: group.discipline, text: group.topics.join("\n") })) : [{ discipline: "", text: "" }],
  );
  const update = (index: number, patch: Partial<Group>) => setGroups((current) => current.map((group, i) => (i === index ? { ...group, ...patch } : group)));

  const payload = JSON.stringify(
    groups
      .filter((group) => group.discipline.trim() || group.text.trim())
      .map((group) => ({ discipline: group.discipline, texts: splitTopicLines(group.text) })),
  );
  const total = groups.reduce((sum, group) => sum + splitTopicLines(group.text).length, 0);

  return (
    <form action={formAction} className="grid gap-4">
      <input type="hidden" name="topics" value={payload} />
      <p className="text-sm text-muted-foreground">
        Uma matéria por cartão e um tópico por linha. Dá para colar a lista do edital: marcadores como “1.” e “-” saem
        sozinhos. Tópicos que você não mudar mantêm os materiais ligados.
      </p>
      {groups.map((group, index) => (
        <fieldset key={index} className="grid gap-3 rounded-lg border bg-card p-4">
          <legend className="sr-only">Matéria {index + 1}</legend>
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto]">
            <div className="grid gap-1.5">
              <Label htmlFor={`g${index}-name`}>Matéria</Label>
              <Input id={`g${index}-name`} value={group.discipline} maxLength={160} placeholder="Ex.: Banco de dados" onChange={(event) => update(index, { discipline: event.target.value })} />
            </div>
            <Button type="button" variant="ghost" onClick={() => setGroups(groups.filter((_, i) => i !== index))} aria-label={`Remover a matéria ${group.discipline || index + 1}`}>
              <Trash2 aria-hidden /> Remover
            </Button>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`g${index}-topics`}>Tópicos ({splitTopicLines(group.text).length})</Label>
            <Textarea
              id={`g${index}-topics`}
              value={group.text}
              rows={Math.min(14, Math.max(4, group.text.split("\n").length + 1))}
              placeholder={"SQL: SELECT, joins e subconsultas\nNormalização\nÍndices"}
              onChange={(event) => update(index, { text: event.target.value })}
            />
          </div>
        </fieldset>
      ))}
      <Button type="button" variant="outline" className="justify-self-start" onClick={() => setGroups([...groups, { discipline: "", text: "" }])}>
        <Plus aria-hidden /> Adicionar matéria
      </Button>
      <FormMessage state={state} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
        <p className="text-sm text-muted-foreground sm:mr-auto">{total} tópicos no total.</p>
        {onDone && (
          <Button variant="ghost" asChild>
            <a href={onDone}>Voltar</a>
          </Button>
        )}
        <SubmitButton pendingText="Salvando…">Salvar conteúdo</SubmitButton>
      </div>
    </form>
  );
}
