"use client";

import { useActionState } from "react";
import { Globe } from "lucide-react";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import type { WebSearchState } from "@/app/(app)/radar/actions";

type Props = { action: (state: WebSearchState, formData: FormData) => Promise<WebSearchState> };

// The answer is shown as plain text (React escapes it; no HTML from the model), the sources as links, and the
// provider's search suggestions in a sandboxed frame, as Google's grounding terms require. Nothing is kept.
export function WebSearch({ action }: Props) {
  const [state, formAction] = useActionState(action, {});
  const answer = state.answer;

  return (
    <section aria-labelledby="web-search-title" className="grid gap-4 rounded-xl border bg-card p-5">
      <div className="grid gap-1">
        <h2 id="web-search-title" className="flex items-center gap-2 font-sans text-lg font-semibold">
          <Globe className="size-4.5 text-primary" aria-hidden /> Procurar na web
        </h2>
        <p className="text-sm text-muted-foreground">
          A IA procura agora concursos abertos e mostra o que achou só para você. Nada fica salvo no Radar; confira sempre
          no link oficial. Usa a sua cota de IA.
        </p>
      </div>
      <form action={formAction} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <Field
          label="Procurar concursos abertos para"
          name="query"
          maxLength={200}
          placeholder="Ex.: analista de TI em Pernambuco"
          defaultValue={state.values?.query ?? ""}
          errors={state.fieldErrors?.query}
        />
        <SubmitButton pendingText="Procurando…">Procurar</SubmitButton>
      </form>
      <FormMessage state={state} />

      {answer && (
        <div className="grid gap-4 border-t pt-4" aria-live="polite">
          <p className="text-sm text-muted-foreground">Resultado da busca por “{answer.query}”, gerado por IA:</p>
          <div className="whitespace-pre-wrap text-[0.95rem] leading-relaxed">{answer.text || "A busca não trouxe resposta."}</div>
          {answer.sources.length > 0 && (
            <div className="grid gap-1">
              <p className="text-sm font-medium">Fontes</p>
              <ul className="grid gap-1 text-sm">
                {answer.sources.map((source) => (
                  <li key={source.url}>
                    <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                      {source.title || source.url}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {answer.suggestionsHtml && (
            <iframe
              title="Sugestões de pesquisa do Google"
              srcDoc={answer.suggestionsHtml}
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              className="h-24 w-full rounded-lg border-0"
            />
          )}
        </div>
      )}
    </section>
  );
}
