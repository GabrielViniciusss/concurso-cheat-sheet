"use client";

import { useActionState, useState } from "react";
import { CircleAlert, Loader2, Sparkles, Wand2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { AiFormState } from "../actions";

const WAIT = "A IA está escrevendo. Pode levar até 2 minutos; não feche a página.";

// "Melhorar com IA": additions only, shown as proposals on this page.
export function ImproveWithAi({ action, global }: { action: (prev: AiFormState, formData: FormData) => Promise<AiFormState>; global: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, {});
  if (!open) {
    return (
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <Sparkles aria-hidden /> Melhorar com IA
      </Button>
    );
  }
  return (
    <form action={formAction} className="grid w-full gap-3 rounded-xl border bg-card p-4">
      <label htmlFor="ai-wish" className="font-medium">
        O que acrescentar?
      </label>
      <Textarea id="ai-wish" name="wish" rows={2} maxLength={1000} placeholder="Ex.: mais exemplos, um quadro-resumo, as pegadinhas da banca" disabled={pending} />
      <p className="text-sm text-muted-foreground">
        A IA só acrescenta: nada do texto atual muda ou sai. Cada acréscimo vira uma proposta para você aceitar.
        {global && " Como este material é da biblioteca comum, o acréscimo aceito vai para o administrador aprovar."}
      </p>
      {state.error && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      {state.done && !pending && <p className="text-sm font-medium text-primary">Propostas prontas: confira logo acima do texto.</p>}
      {pending && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> {WAIT}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />} Pedir acréscimos
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          Fechar
        </Button>
      </div>
    </form>
  );
}

// Notes and PDFs → a new Markdown material, as a proposal.
export function MaterialFromSource({ action, kindLabel }: { action: (prev: AiFormState) => Promise<AiFormState>; kindLabel: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-2">
      <Button type="submit" variant="outline" disabled={pending} className="justify-self-start">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Wand2 aria-hidden />} Transformar {kindLabel} em material com IA
      </Button>
      {pending && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> {WAIT}
        </p>
      )}
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      {state.done && !pending && <p className="text-sm font-medium text-primary">Proposta pronta: confira logo acima.</p>}
    </form>
  );
}
