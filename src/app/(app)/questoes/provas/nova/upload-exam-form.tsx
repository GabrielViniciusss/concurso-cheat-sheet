"use client";

import Link from "next/link";
import { useActionState, useState, type ComponentProps } from "react";
import { FileUp, Paperclip } from "lucide-react";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import { PdfUpload } from "@/components/pdf-upload";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";
import type { UploadPrefill } from "@/lib/prior-search/model";
import { uploadExam } from "../actions";

/**
 * A PDF the server already downloaded into the person's folder (search for prior exams). "Trocar PDF" falls back to
 * the normal upload; the downloaded file, then unused, goes with the daily cleanup of orphan uploads.
 */
function StoredOrUpload({ storedPath, storedName, ...upload }: ComponentProps<typeof PdfUpload> & { storedPath?: string; storedName?: string }) {
  const [replacing, setReplacing] = useState(false);
  if (!storedPath || replacing) return <PdfUpload {...upload} />;
  return (
    <div className="grid gap-1.5">
      <p className="text-sm leading-none font-medium">{upload.label}</p>
      <input type="hidden" name={upload.name} value={storedPath} />
      <div className="flex min-h-14 flex-wrap items-center gap-3 rounded-lg border border-dashed bg-card px-3 py-2">
        <p className="flex min-w-0 flex-1 items-center gap-2 text-sm">
          <Paperclip className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">{storedName || "PDF baixado"}</span>
          <span className="shrink-0 text-muted-foreground">baixado do link</span>
        </p>
        <Button type="button" variant="outline" onClick={() => setReplacing(true)}>
          <FileUp aria-hidden /> Trocar PDF
        </Button>
      </div>
      {upload.errors?.[0] && (
        <p className="text-sm text-destructive" role="alert">
          {upload.errors[0]}
        </p>
      )}
    </div>
  );
}

export function UploadExamForm({ userId, prefill = {} }: { userId: string; prefill?: UploadPrefill }) {
  const [state, formAction] = useActionState<FormState, FormData>(uploadExam, {});
  const [bookletName, setBookletName] = useState(prefill.bookletPath ? (prefill.bookletName ?? "") : "");
  const [answerKeyName, setAnswerKeyName] = useState(prefill.answerKeyPath ? (prefill.answerKeyName ?? "") : "");
  const errors = state.fieldErrors ?? {};
  const values = { ...prefill, ...state.values };

  return (
    <form action={formAction} className="grid gap-5 rounded-xl border bg-card p-4 sm:p-6" noValidate>
      <input type="hidden" name="bookletName" value={bookletName} />
      <input type="hidden" name="answerKeyName" value={answerKeyName} />
      {prefill.bookletPath && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm" role="status">
          Baixamos o PDF do link que você escolheu. Confira os dados abaixo e envie para extrair as questões.
        </p>
      )}
      <StoredOrUpload
        storedPath={prefill.bookletPath}
        storedName={prefill.bookletName}
        bucket="provas"
        userId={userId}
        name="bookletPath"
        label="Caderno de prova (PDF)"
        required
        hint="O PDF com o texto das questões, como a banca publicou. PDF só de imagem (digitalizado) ainda não é lido."
        errors={errors.bookletPath}
        onUploaded={(file) => setBookletName(file.name)}
      />
      <StoredOrUpload
        storedPath={prefill.answerKeyPath}
        storedName={prefill.answerKeyName}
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
