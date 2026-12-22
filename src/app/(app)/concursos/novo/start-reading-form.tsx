"use client";

import { useActionState } from "react";
import { Sparkles } from "lucide-react";
import { FormMessage, SubmitButton } from "@/components/forms";
import { PdfUpload } from "@/components/pdf-upload";
import { startReading } from "./edital/actions";

export function StartReadingForm({ userId }: { userId: string }) {
  const [state, formAction] = useActionState(startReading, {});
  return (
    <form action={formAction} className="grid gap-4 rounded-xl border bg-card p-5 sm:p-6" noValidate>
      <div>
        <p className="flex items-center gap-2 font-heading text-lg font-semibold">
          <Sparkles className="size-5 text-primary" aria-hidden /> Ler o edital com IA
        </p>
        <p className="text-sm text-muted-foreground">
          Envie o PDF: a IA preenche concurso, cargo, conteúdo programático e regras da prova, indicando a página de cada
          dado. Você confere antes de salvar. Um edital já lido por alguém não gasta IA de novo.
        </p>
      </div>
      <PdfUpload bucket="editais" userId={userId} name="editalPath" label="Edital em PDF" required errors={state.fieldErrors?.editalPath} />
      <FormMessage state={state} />
      <SubmitButton className="justify-self-start" pendingText="Preparando a leitura…">
        Ler o edital
      </SubmitButton>
    </form>
  );
}
