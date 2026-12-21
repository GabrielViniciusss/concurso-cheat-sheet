"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { FormMessage, SubmitButton } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/lib/auth/schemas";

export type LinkExam = {
  id: string;
  title: string;
  roleName: string;
  linked: boolean;
  groups: { discipline: string; topics: { id: string; text: string; linked: boolean; sections: string | null }[] }[];
};

export function LinksForm({ action, exams, sectionHint, cancelHref }: { action: (state: FormState, data: FormData) => Promise<FormState>; exams: LinkExam[]; sectionHint: string | null; cancelHref: string }) {
  const [state, formAction] = useActionState(action, {});
  const [linked, setLinked] = useState(() => new Set(exams.filter((exam) => exam.linked).map((exam) => exam.id)));
  const [topics, setTopics] = useState(() => new Set(exams.flatMap((exam) => exam.groups.flatMap((group) => group.topics.filter((topic) => topic.linked).map((topic) => topic.id)))));
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-4">
      {exams.map((exam) => {
        const on = linked.has(exam.id);
        return (
          <fieldset key={exam.id} className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5">
            <legend className="sr-only">{exam.title}</legend>
            <label className="flex min-h-10 items-center gap-3">
              <input
                type="checkbox"
                name={`exam:${exam.id}`}
                className="size-5 accent-primary"
                checked={on}
                onChange={(event) => {
                  const next = new Set(linked);
                  if (event.target.checked) next.add(exam.id);
                  else next.delete(exam.id);
                  setLinked(next);
                }}
              />
              <span>
                <span className="font-semibold">{exam.title}</span>
                <span className="block text-sm text-muted-foreground">{exam.roleName}</span>
              </span>
            </label>
            {on && exam.groups.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Este concurso ainda não tem tópicos.{" "}
                <Link className="text-primary underline" href={`/concursos/${exam.id}/edital`}>
                  Cadastrar o conteúdo
                </Link>
              </p>
            )}
            {on &&
              exam.groups.map((group) => (
                <div key={group.discipline} className="grid gap-1.5 border-t pt-3">
                  <p className="text-sm font-semibold">{group.discipline}</p>
                  <ul className="grid gap-1.5">
                    {group.topics.map((topic) => {
                      const checked = topics.has(topic.id);
                      const sectionsName = `sections:${topic.id}`;
                      return (
                        <li key={topic.id} className="grid gap-2 sm:grid-cols-[1fr_11rem] sm:items-center">
                          <label className="flex min-h-10 items-start gap-3 py-1 text-[0.95rem]">
                            <input
                              type="checkbox"
                              name={`topic:${topic.id}`}
                              className="mt-1 size-4.5 shrink-0 accent-primary"
                              checked={checked}
                              onChange={(event) => {
                                const next = new Set(topics);
                                if (event.target.checked) next.add(topic.id);
                                else next.delete(topic.id);
                                setTopics(next);
                              }}
                            />
                            {topic.text}
                          </label>
                          {checked && (
                            <div className="grid gap-1">
                              <Input
                                name={sectionsName}
                                aria-label={`Seções para “${topic.text}”`}
                                placeholder="Seções (ex.: 1, 3-5)"
                                defaultValue={topic.sections ?? ""}
                                aria-invalid={errors[sectionsName] ? true : undefined}
                              />
                              {errors[sectionsName] && <p className="text-xs text-destructive">{errors[sectionsName][0]}</p>}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
          </fieldset>
        );
      })}
      {sectionHint && <p className="text-sm text-muted-foreground">{sectionHint}</p>}
      <FormMessage state={state} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" asChild>
          <Link href={cancelHref}>Cancelar</Link>
        </Button>
        <SubmitButton pendingText="Salvando…">Salvar ligações</SubmitButton>
      </div>
    </form>
  );
}
