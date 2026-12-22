import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/dates";
import { countWords, elapsedSeconds, estimateLines, formatMinutes, formatScore, type Rubric } from "@/lib/essays/model";
import type { EssayAttempt } from "@/lib/essays/queries";

// Attempts of one theme side by side: time used, size, total and each criterion.
export function AttemptsTable({ attempts, rubric, basePath, timezone }: { attempts: EssayAttempt[]; rubric: Rubric | null; basePath: string; timezone: string }) {
  const criteria: string[] = rubric
    ? rubric.map((r) => r.criterio)
    : [...new Set(attempts.flatMap((a) => a.correction?.criterios.map((c) => c.criterio) ?? []))].slice(0, 8);

  return (
    <div className="md-table" tabIndex={0} role="region" aria-label="Tentativas (role para os lados)">
      <table className="w-full min-w-2xl text-sm">
        <thead>
          <tr className="border-b text-left">
            <th scope="col" className="px-3 py-2 font-medium">
              Tentativa
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Tempo
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Palavras
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Linhas
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Nota
            </th>
            {criteria.map((c) => (
              <th key={c} scope="col" className="max-w-40 px-3 py-2 text-right font-medium" title={c}>
                <span className="line-clamp-2">{c}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {attempts.map((a) => {
            const byName = new Map(a.correction?.criterios.map((c) => [c.criterio, c]) ?? []);
            return (
              <tr key={a.id} className="border-b align-top last:border-0">
                <th scope="row" className="px-3 py-2 text-left font-normal">
                  <Link href={`${basePath}/tentativa/${a.id}`} className="inline-flex min-h-10 items-center font-medium text-primary underline-offset-4 hover:underline">
                    {formatDateTime(a.startedAt, timezone)}
                  </Link>
                  {!a.submittedAt && (
                    <Badge variant="outline" className="ml-2">
                      Rascunho
                    </Badge>
                  )}
                </th>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                  {a.submittedAt ? formatMinutes(elapsedSeconds(a.startedAt, a.submittedAt)) : "—"}
                  {a.limitMinutes ? <span className="text-muted-foreground"> / {a.limitMinutes} min</span> : null}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{countWords(a.text)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{estimateLines(a.text)}</td>
                <td className="px-3 py-2 text-right font-medium whitespace-nowrap tabular-nums">
                  {a.correction ? `${formatScore(a.correction.total)} / ${formatScore(a.correction.max)}` : a.submittedAt ? <span className="font-normal text-muted-foreground">sem correção</span> : "—"}
                </td>
                {criteria.map((name) => {
                  const c = byName.get(name);
                  return (
                    <td key={name} className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                      {c ? `${formatScore(c.nota)} / ${formatScore(c.max)}` : "—"}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
