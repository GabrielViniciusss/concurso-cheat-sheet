"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import { PdfUpload } from "@/components/pdf-upload";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";

export type ExamFormDefaults = Partial<
  Record<
    "title" | "organization" | "banca" | "officialUrl" | "registrationEnd" | "examDate" | "roleName" | "vacancies" | "salary",
    string
  >
>;

type FieldName = keyof ExamFormDefaults;

// Filled by the AI reading of the edital: each field links to the page it came from, the PDF is already
// attached, and the reviewed content goes along in `children`.
export type ExamFormReading = {
  hidden: Record<string, string>;
  pages: Partial<Record<FieldName, number | null>>;
  editalUrl: string | null;
};

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  userId: string;
  defaults?: ExamFormDefaults;
  hasEdital?: boolean;
  submitLabel: string;
  cancelHref: string;
  reading?: ExamFormReading;
  children?: React.ReactNode;
};

function Group({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-4 rounded-xl border bg-card p-5 sm:p-6">
      <legend className="sr-only">{title}</legend>
      <div aria-hidden>
        <p className="font-heading text-lg font-semibold">{title}</p>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </fieldset>
  );
}

export function ExamForm({ action, userId, defaults = {}, hasEdital, submitLabel, cancelHref, reading, children }: Props) {
  const [state, formAction] = useActionState(action, {});
  const value = (name: keyof ExamFormDefaults) => state.values?.[name] ?? defaults[name] ?? "";
  const errors = state.fieldErrors ?? {};
  const source = (name: FieldName, hint?: string) => {
    if (!reading) return hint;
    const page = reading.pages[name];
    if (!page) return reading.hidden.jobId ? "Não encontrado no edital: preencha se souber." : hint;
    return reading.editalUrl ? (
      <a href={`${reading.editalUrl}#page=${page}`} target="_blank" rel="noreferrer" className="underline underline-offset-2">
        Edital, página {page}
      </a>
    ) : (
      `Edital, página ${page}`
    );
  };

  return (
    <form action={formAction} className="grid gap-6" noValidate>
      {reading && Object.entries(reading.hidden).map(([name, val]) => <input key={name} type="hidden" name={name} value={val} />)}
      <Group title="Concurso">
        <Field
          label="Nome do concurso"
          name="title"
          required
          maxLength={120}
          placeholder="Ex.: TRT 6ª Região 2026"
          defaultValue={value("title")}
          errors={errors.title}
          hint={source("title")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Órgão" name="organization" maxLength={160} placeholder="Ex.: Tribunal Regional do Trabalho" defaultValue={value("organization")} errors={errors.organization} hint={source("organization")} />
          <Field label="Banca" name="banca" maxLength={80} placeholder="Ex.: FGV, Cebraspe" defaultValue={value("banca")} errors={errors.banca} hint={source("banca")} />
        </div>
        <Field
          label="Link oficial"
          name="officialUrl"
          type="url"
          inputMode="url"
          placeholder="https://"
          defaultValue={value("officialUrl")}
          errors={errors.officialUrl}
          hint={reading ? "Página do concurso no site da banca ou do órgão. O edital não costuma trazer." : "Página do concurso no site da banca ou do órgão."}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Inscrições até" name="registrationEnd" type="date" defaultValue={value("registrationEnd")} errors={errors.registrationEnd} hint={source("registrationEnd")} />
          <Field label="Data da prova" name="examDate" type="date" defaultValue={value("examDate")} errors={errors.examDate} hint={source("examDate")} />
        </div>
        {!reading && (
        <PdfUpload
          bucket="editais"
          userId={userId}
          name="editalPath"
          label="Edital em PDF (opcional)"
          current={hasEdital ? "Edital já enviado." : null}
          hint="Fica guardado com o concurso. Para a IA ler o edital, use “Ler o edital com IA” no topo da página."
          errors={errors.editalPath}
        />
        )}
        {hasEdital && (
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" name="removeEdital" className="size-4 accent-primary" /> Remover o edital enviado
          </label>
        )}
      </Group>

      <Group title="Cargo" description="O cargo que você vai fazer. Cada cargo tem suas regras e seu conteúdo.">
        <Field label="Cargo" name="roleName" required maxLength={160} placeholder="Ex.: Analista Judiciário – TI" defaultValue={value("roleName")} errors={errors.roleName} hint={source("roleName")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vagas" name="vacancies" maxLength={120} placeholder="Ex.: 10 + cadastro reserva" defaultValue={value("vacancies")} errors={errors.vacancies} hint={source("vacancies")} />
          <Field label="Salário" name="salary" maxLength={120} placeholder="Ex.: R$ 13.994,78" defaultValue={value("salary")} errors={errors.salary} hint={source("salary")} />
        </div>
      </Group>

      {children}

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
