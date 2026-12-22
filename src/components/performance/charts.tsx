import { formatDate } from "@/lib/dates";
import { MIN_SAMPLE, percent, type Stat, type WeekStat } from "@/lib/performance/model";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// Charts of the Desempenho page: plain CSS bars in theme tokens (no chart library), one series each, a native
// tooltip per bar and the same numbers in a table for screen readers and for anyone who prefers reading.

const shortDate = (iso: string) => formatDate(iso, { day: "2-digit", month: "2-digit" });

/** Horizontal accuracy bar with "certas/respondidas · %", flagged when the sample is small. */
export function RateBar({ stat, label }: { stat: Stat; label: string }) {
  const width = stat.rate === null ? 0 : Math.round(stat.rate * 100);
  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="min-w-0 font-medium">{label}</span>
        <span className="flex items-center gap-2 text-sm tabular-nums">
          {stat.answered > 0 && stat.small && (
            <Badge variant="outline" className="font-normal">
              poucas questões
            </Badge>
          )}
          {stat.answered === 0 ? (
            <span className="text-muted-foreground">nenhuma questão ainda</span>
          ) : (
            <>
              <span className="text-muted-foreground">
                {stat.correct}/{stat.answered}
              </span>
              <strong className="w-10 text-right">{percent(stat.rate)}</strong>
            </>
          )}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className={cn("h-full rounded-full", stat.small ? "bg-primary/45" : "bg-primary")} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function Columns({ weeks, value, title, max }: { weeks: WeekStat[]; value: (w: WeekStat) => number | null; title: (w: WeekStat) => string; max: number }) {
  return (
    <div aria-hidden className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
      <div className="flex h-32 items-end gap-0.5 border-b border-border sm:gap-1">
        {weeks.map((week) => {
          const v = value(week);
          const height = v === null || max === 0 ? 0 : Math.max(2, Math.round((v / max) * 100));
          return (
            <div key={week.start} title={title(week)} className="group flex h-full flex-1 items-end rounded-t-sm hover:bg-muted/70">
              <div
                className={cn("w-full rounded-t-[4px]", week.small && v !== null && week.answered > 0 ? "bg-primary/45" : "bg-primary")}
                style={{ height: `${height}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-0.5 text-[0.65rem] text-muted-foreground tabular-nums sm:gap-1 sm:text-xs">
        {weeks.map((week, i) => (
          <span key={week.start} className={cn("min-w-0 flex-1 whitespace-nowrap", i % 3 !== 0 && "invisible")}>
            {shortDate(week.start)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Weekly volume and accuracy, as two charts with the same weeks (never one chart with two scales). */
export function WeeklyCharts({ weeks }: { weeks: WeekStat[] }) {
  const current = weeks[weeks.length - 1];
  const maxAnswered = Math.max(0, ...weeks.map((w) => w.answered));
  const weekLabel = (w: WeekStat) => `Semana de ${shortDate(w.start)}`;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <figure className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <figcaption className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <span className="font-medium">Questões por semana</span>
          <span className="text-muted-foreground">esta semana: {current.answered}</span>
        </figcaption>
        <Columns weeks={weeks} max={maxAnswered} value={(w) => w.answered} title={(w) => `${weekLabel(w)}: ${w.answered} questões`} />
      </figure>
      <figure className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <figcaption className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <span className="font-medium">Acerto por semana</span>
          <span className="text-muted-foreground">esta semana: {percent(current.rate)}</span>
        </figcaption>
        <Columns
          weeks={weeks}
          max={1}
          value={(w) => w.rate}
          title={(w) => `${weekLabel(w)}: ${w.rate === null ? "sem questões" : `${percent(w.rate)} de ${w.answered}`}`}
        />
        <p className="text-xs text-muted-foreground">Barra clara: semana com menos de {MIN_SAMPLE} questões, porcentagem pouco confiável.</p>
      </figure>
      <details className="text-sm">
        <summary className="flex min-h-10 cursor-pointer items-center text-primary">Ver em tabela</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <caption className="sr-only">Questões e acerto por semana, últimas {weeks.length} semanas</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="py-1 font-medium">
                Semana de
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Questões
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Acertos
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                %
              </th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.start} className="border-t">
                <th scope="row" className="py-1 font-normal">
                  {formatDate(w.start, { day: "numeric", month: "short" })}
                </th>
                <td className="py-1 text-right">{w.answered}</td>
                <td className="py-1 text-right">{w.correct}</td>
                <td className="py-1 text-right">{percent(w.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
