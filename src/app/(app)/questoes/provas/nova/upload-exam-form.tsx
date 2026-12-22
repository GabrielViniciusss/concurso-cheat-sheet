"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import { PdfUpload } from "@/components/pdf-upload";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";
import { uploadExam } from "../actions";

export function UploadExamForm({ userId }: { userId: string }) {
  const [state, formAction] = useActionState<FormState, FormData>(uploadExam, {});
  const [bookletName, setBookletName] = useState("");
  const [answerKeyName, setAnswerKeyName] = useState("");
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};

  return (
    <form action={formAction} className="grid gap-5 rounded-xl border bg-card p-4 sm:p-6" noValidate>
      <input type="hidden" name="bookletName" value={bookletName} />
      <input type="hidden" name="answerKeyName" value={answerKeyName} />
      <PdfUpload
        bucket="provas"
        userId={userId}
        name="bookletPath"
        label="Caderno de prova (PDF)"
        required
        hint="O PDF com o texto das questões, como a banca publicou. PDF só de imagem (digitalizado) ainda não é lido."
        errors={errors.bookletPath}
        onUploaded={(file) => setBookletName(file.name)}
      />
      <PdfUpload
        bucket="provas"
        userId={userId}
        name="answerKeyPath"
        label="Gabarito oficial (PDF, opcional)"
        hint="Pode ser o arquivo com o gabarito de vários cargos: escolhemos a parte certa e você confere."
        errors={errors.answerKeyPath}
        onUploaded={(file) => setAnswerKeyName(file.name)}
      />
      <div className="grid gap-5 sm:grid-cols-[1fr_8rem]">
        <Field label="Banca" name="banca" required maxLength={80} placeholder="Ex.: FGV, Cebraspe" defaultValue={values.banca} errors={errors.banca} />
        <Field label="Ano" name="year" required inputMode="numeric" maxLength={4} defaultValue={values.year} errors={errors.year} />
      </div>
      <Field label="Órgão" name="organization" required maxLength={160} placeholder="Ex.: Tribunal de Justiça de Mato Grosso" defaultValue={values.organization} errors={errors.organization} />
      <Field label="Cargo" name="role" required maxLength={200} placeholder="Ex.: Analista Judiciário – Economia" defaultValue={values.role} errors={errors.role} />
      <Field
        label="Link da página oficial (opcional)"
        name="officialUrl"
        type="url"
        inputMode="url"
        placeholder="https://"
        defaultValue={values.officialUrl}
        errors={errors.officialUrl}
        hint="Aparece junto de cada questão como fonte."
      />
      <FormMessage state={state} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" asChild>
          <Link href="/questoes/provas">Cancelar</Link>
        </Button>
        <SubmitButton pendingText="Lendo a prova…">Enviar e extrair</SubmitButton>
      </div>
    </form>
  );
}
