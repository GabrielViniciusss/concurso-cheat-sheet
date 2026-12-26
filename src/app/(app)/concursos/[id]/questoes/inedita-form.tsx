"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ListPlus, Sparkles } from "lucide-react";
import { Field, FormMessage, SelectField, SubmitButton } from "@/components/forms";
import type { FormState } from "@/lib/auth/schemas";
import { generateIneditasAction, listFromIneditas, type IneditaState } from "./actions";

type Subject = { id: string; name: string; topics: string[] };

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function Outcome({ userExamId, outcome }: { userExamId: string; outcome: NonNullable<IneditaState["outcome"]> }) {
  const [state, action] = useActionState<FormState, FormData>(listFromIneditas.bind(null, userExamId), {});
  const { created, discarded } = outcome;
  const dropped = discarded.similar + discarded.mismatch + discarded.invalid;
  const reasons = [
    discarded.similar ? `${plural(discarded.similar, "parecida demais", "parecidas demais")} com questões do banco` : null,
    discarded.mismatch ? `${plural(discarded.mismatch, "não foi resolvida", "não foram resolvidas")} igual ao gabarito na conferência` : null,
    discarded.invalid ? `${plural(discarded.invalid, "veio incompleta", "vieram incompletas")} ou fora do formato` : null,
  ].filter(Boolean);
  const params = new URLSearchParams({ origem: "ai", materia: outcome.subjectId });
  if (outcome.bancaId) params.set("banca", outcome.bancaId);

  return (
    <div role="status" className="grid gap-3 rounded-lg border bg-background p-4">
      <p className="font-medium">
        {created.length
          ? `${plural(created.length, "questão inédita criada", "questões inéditas criadas")} em ${outcome.subjectName}.`
          : "Nenhuma questão passou na conferência."}
      </p>
      {reasons.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {plural(dropped, "descartada", "descartadas")}:{" "}
          {reasons.join("; ")}.
        </p>
      )}
      {created.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Você já pode resolver {created.length === 1 ? "esta questão" : "estas questões"}: {created.length === 1 ? "ela aparece" : "elas aparecem"} com
          a marca “Inédita, não revisada”. Os outros estudantes {created.length === 1 ? "a veem" : "as veem"} depois que um administrador revisar.
        </p>
      )}
      {outcome.smallSample && (
        <p className="text-sm text-muted-foreground">O perfil da banca ainda tem poucas questões: o estilo pode não ser o dela.</p>
      )}
      {created.length > 0 && (
        <div className="flex flex-wrap items-end gap-3">
          <Link href={`/questoes?${params}`} className="inline-flex min-h-10 items-center text-primary hover:underline">
            Ver as inéditas no banco
          </Link>
          <form action={action} className="flex flex-wrap items-end gap-2">
            {created.map((id) => (
              <input key={id} type="hidden" name="id" value={id} />
            ))}
            <Field label="Nome da lista" name="name" defaultValue={`Inéditas de ${outcome.subjectName}`} maxLength={120} className="min-w-56" />
            <SubmitButton variant="outline" pendingText="Criando…">
              <ListPlus aria-hidden /> Criar lista com estas
            </SubmitButton>
          </form>
        </div>
      )}
      <FormMessage state={state} />
    </div>
  );
}

export function IneditaForm({ userExamId, subjects, bancaName }: { userExamId: string; subjects: Subject[]; bancaName: string | null }) {
  const [state, action] = useActionState<IneditaState, FormData>(generateIneditasAction.bind(null, userExamId), {});
  const [subjectId, setSubjectId] = useState(state.values?.subject ?? subjects[0]?.id ?? "");
  const topics = subjects.find((s) => s.id === subjectId)?.topics ?? [];
  const errors = state.fieldErrors ?? {};

  return (
    <details className="group rounded-xl border bg-card" open={!!state.outcome || !!state.error || undefined}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
        <Sparkles className="size-4 text-primary" aria-hidden />
        Gerar questões inéditas
        <span className="ml-auto text-sm font-normal text-muted-foreground group-open:hidden">Abrir</span>
      </summary>
      <div className="grid gap-4 border-t px-4 py-4">
        <p className="max-w-prose text-sm text-muted-foreground">
          A IA escreve questões {bancaName ? `no estilo da ${bancaName}` : "no estilo das bancas"}, a partir do perfil da banca e dos seus
          materiais. Cada uma é conferida: saem as parecidas demais com o banco e as que outra chamada da IA não acerta sem ver o gabarito.
          As que passam aparecem para você na hora; para os outros estudantes, depois que um administrador revisar.
        </p>
        <form action={action} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-start">
          <SelectField
            label="Matéria"
            name="subject"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            errors={errors.subject}
            className="sm:col-span-2 lg:col-span-1"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </SelectField>
          <Field
            label="Assunto (opcional)"
            name="topic"
            list="inedita-topics"
            defaultValue={state.values?.topic}
            maxLength={300}
            errors={errors.topic}
            placeholder="Ex.: Crase"
            className="sm:col-span-2 lg:col-span-1"
          />
          <datalist id="inedita-topics">
            {topics.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <SelectField label="Quantidade" name="count" defaultValue={state.values?.count ?? "3"} errors={errors.count}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </SelectField>
          <SelectField label="Formato" name="format" defaultValue={state.values?.format ?? "auto"} errors={errors.format}>
            <option value="auto">{bancaName ? `Como a ${bancaName} costuma cobrar` : "Múltipla escolha (padrão)"}</option>
            <option value="multiple_choice">Múltipla escolha</option>
            <option value="true_false">Certo ou errado</option>
          </SelectField>
          <div className="sm:col-span-2 lg:col-span-4">
            <SubmitButton pendingText="Escrevendo e conferindo… pode levar até 3 minutos">
              <Sparkles aria-hidden /> Gerar questões
            </SubmitButton>
          </div>
        </form>
        <FormMessage state={{ error: state.error }} />
        {state.outcome && <Outcome key={state.outcome.created.join() || "none"} userExamId={userExamId} outcome={state.outcome} />}
      </div>
    </details>
  );
}
