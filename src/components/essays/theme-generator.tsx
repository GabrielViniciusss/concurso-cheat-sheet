"use client";

import { useActionState, useState } from "react";
import { CircleAlert, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { FormMessage, SubmitButton } from "@/components/forms";
import { MarkdownView } from "@/components/materials/markdown-view";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/auth/schemas";
import type { ThemeState } from "@/app/(app)/concursos/[id]/discursiva/actions";
import { formatScore } from "@/lib/essays/model";
import { RubricList } from "./rubric-list";

// "Gerar tema com IA": the theme shows here; only "Salvar tema" stores it (the AI proposes, the person approves).
export function ThemeGenerator({
  generate,
  save,
}: {
  generate: (prev: ThemeState, formData: FormData) => Promise<ThemeState>;
  save: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [open, setOpen] = useState(false);
  const [state, generateAction, generating] = useActionState(generate, {});
  const [saveState, saveAction] = useActionState(save, {});
  const theme = state.theme;

  if (!open) {
    return (
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <Sparkles aria-hidden /> Gerar tema com IA
      </Button>
    );
  }

  return (
    <section aria-labelledby="ai-theme-title" className="grid w-full gap-4 rounded-xl border bg-card p-4 md:p-5">
      <h3 id="ai-theme-title" className="flex items-center gap-2 font-semibold">
        <Sparkles className="size-4 text-primary" aria-hidden /> Gerar tema com IA
      </h3>
      <form action={generateAction} className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="grid gap-1.5">
          <Label htmlFor="theme-wish">Sobre o quê? (opcional)</Label>
          <Input id="theme-wish" name="wish" maxLength={500} defaultValue={state.wish} placeholder="Ex.: responsabilidade civil do Estado" disabled={generating} />
        </div>
        <Button type="submit" disabled={generating}>
          {generating ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />} {theme ? "Gerar com este pedido" : "Gerar tema"}
        </Button>
      </form>
      <p className="text-sm text-muted-foreground">
        A IA escreve um tema no formato do edital deste concurso, com o espelho de correção. Nada é salvo até você clicar em “Salvar tema”.
      </p>
      {generating && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> A IA está escrevendo o tema. Pode levar até 1 minuto.
        </p>
      )}
      {state.error && !generating && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      {theme && !generating && (
        <article className="grid gap-4 rounded-lg border bg-background p-4" aria-label="Tema gerado">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-lg font-semibold">{theme.titulo}</h4>
            <Badge variant="outline">Prévia</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {[
              theme.linhas_min && `mínimo ${theme.linhas_min} linhas`,
              theme.linhas_max && `máximo ${theme.linhas_max} linhas`,
              theme.nota_max !== null && `nota máxima ${formatScore(theme.nota_max)}`,
            ]
              .filter(Boolean)
              .join(" · ") || "Sem limites informados"}
          </p>
          <MarkdownView content={theme.enunciado} />
          <div className="grid gap-2">
            <h5 className="font-medium">Espelho de correção</h5>
            <RubricList rubric={theme.espelho} />
          </div>
          <div className="flex flex-wrap gap-2">
            <form action={saveAction}>
              <input type="hidden" name="theme" value={JSON.stringify(theme)} />
              <SubmitButton pendingText="Salvando…">Salvar tema</SubmitButton>
            </form>
            <form action={generateAction}>
              <input type="hidden" name="wish" value={state.wish ?? ""} />
              <input type="hidden" name="again" value="1" />
              <Button type="submit" variant="outline">
                <RefreshCw aria-hidden /> Gerar outro
              </Button>
            </form>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Fechar
            </Button>
          </div>
          <FormMessage state={saveState} />
        </article>
      )}
      {!theme && !generating && (
        <Button type="button" variant="ghost" className="justify-self-start" onClick={() => setOpen(false)}>
          Fechar
        </Button>
      )}
    </section>
  );
}
