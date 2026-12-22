import { Info } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { formatDateTime } from "@/lib/dates";
import { findQuote, formatScore, scoreLabel, scorePercent, type Correction } from "@/lib/essays/model";

export const ESTIMATE_NOTE =
  "A nota é uma estimativa da IA a partir do tema e do espelho, não a nota da banca. Corretores diferentes dão notas diferentes; use-a para ver o que melhorar.";

// The AI correction: total, criteria with comments, passages to improve (numbered like the marks in the text).
export function CorrectionView({ correction, text, correctedAt, timezone }: { correction: Correction; text: string; correctedAt: string | null; timezone: string }) {
  const pct = scorePercent(correction.total, correction.max);
  return (
    <section aria-labelledby="correction-title" className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="correction-title" className="text-xl font-semibold">
            Correção com IA
          </h2>
          {correctedAt && <p className="text-sm text-muted-foreground">Feita em {formatDateTime(correctedAt, timezone)}</p>}
        </div>
        <p className="text-right">
          <span className="block text-sm text-muted-foreground">Nota estimada</span>
          <span className="text-3xl font-semibold tabular-nums">{scoreLabel(correction.total, correction.max)}</span>
          {pct !== null && <span className="ml-2 text-muted-foreground tabular-nums">({pct}%)</span>}
        </p>
      </div>
      <Alert>
        <Info aria-hidden />
        <AlertDescription>{ESTIMATE_NOTE}</AlertDescription>
      </Alert>

      {correction.resumo && <p className="rounded-xl border bg-highlight/30 p-4 text-[0.95rem]">{correction.resumo}</p>}

      <div className="md-table" tabIndex={0} role="region" aria-label="Notas por critério (role para os lados)">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th scope="col" className="px-3 py-2 font-medium">
                Critério
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium whitespace-nowrap">
                Nota
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Comentário
              </th>
            </tr>
          </thead>
          <tbody>
            {correction.criterios.map((c, i) => (
              <tr key={i} className="border-b align-top last:border-0">
                <th scope="row" className="px-3 py-2 text-left font-medium">
                  {c.criterio}
                </th>
                <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                  {formatScore(c.nota)} / {formatScore(c.max)}
                </td>
                <td className="px-3 py-2 text-muted-foreground">{c.comentario}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {correction.melhorar.length > 0 && (
        <div className="grid gap-2">
          <h3 className="font-semibold">Trechos a melhorar</h3>
          <ol className="grid gap-2">
            {correction.melhorar.map((m, i) => {
              const found = findQuote(text, m.trecho) !== null;
              return (
                <li key={i} id={`melhorar-${i + 1}`} className="grid gap-1 rounded-lg border bg-card p-3">
                  <p className="flex gap-2">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-highlight text-xs font-semibold text-highlight-foreground" aria-hidden>
                      {i + 1}
                    </span>
                    <span className="italic">
                      “{m.trecho}”
                      {!found && m.trecho && <span className="ml-1 text-xs text-muted-foreground not-italic">(trecho não localizado no texto)</span>}
                    </span>
                  </p>
                  <p className="text-sm text-muted-foreground sm:pl-8">{m.sugestao}</p>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
