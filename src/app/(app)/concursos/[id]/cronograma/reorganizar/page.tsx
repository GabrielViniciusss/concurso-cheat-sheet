import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, ArrowRight, CircleAlert } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { formatDate, todayIn } from "@/lib/dates";
import { getPreferences, getSchedule, toPlan } from "@/lib/schedule/queries";
import { reorganize, type Strategy } from "@/lib/schedule/reorganize";
import { SubmitButton } from "@/components/forms";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { loadExam } from "../../exam-header";
import { applyReorganization } from "../actions";

export const metadata: Metadata = { title: "Reorganizar cronograma" };

const STRATEGIES: Record<Strategy, { label: string; text: string }> = {
  push: {
    label: "Empurrar",
    text: "Os dias atrasados vêm primeiro e o resto do plano anda para a frente. Mantém a ordem e a mistura de matérias de cada dia; o fim do cronograma pode ficar mais tarde.",
  },
  fit: {
    label: "Encaixar",
    text: "Cada bloco atrasado entra no primeiro dia com espaço (menos de 3 temas), de preferência sem a mesma matéria. O fim não muda; o que não couber fica onde está.",
  },
};

const short = (date: string) => formatDate(date, { weekday: "short", day: "2-digit", month: "2-digit" });

export default function ReorganizePage({ params, searchParams }: PageProps<"/concursos/[id]/cronograma/reorganizar">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <Reorganize params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Reorganize({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, myExam, query] = await Promise.all([requireUser(), loadExam(params), searchParams]);
  const base = `/concursos/${myExam.id}`;
  const strategy: Strategy = query.modo === "fit" ? "fit" : "push";
  const [schedule, preferences] = await Promise.all([getSchedule(myExam.id), getPreferences(myExam.id)]);
  const today = todayIn(user.timezone);
  const result = schedule ? reorganize(toPlan(schedule.sessions), today, strategy, preferences) : null;
  const examDate = myExam.exam.examDate;
  const pastExam = examDate && result?.endAfter && result.endAfter >= examDate;

  const byDate = new Map<string, NonNullable<typeof result>["moves"]>();
  for (const move of result?.moves ?? []) byDate.set(move.to, [...(byDate.get(move.to) ?? []), move]);

  return (
    <div className="grid max-w-3xl gap-6">
      <div className="grid gap-2">
        <Link href={`${base}/cronograma`} className="flex min-h-10 items-center gap-1.5 self-start text-sm text-primary hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> Cronograma
        </Link>
        <h2 className="text-2xl font-semibold">Reorganizar o que ficou para trás</h2>
        <p className="text-muted-foreground">
          Nada concluído sai do lugar e as folgas continuam folgas. Confira o que muda antes de aplicar.
        </p>
      </div>

      {query.erro && (
        <Alert variant="destructive" role="alert">
          <CircleAlert />
          <AlertDescription>Não foi possível aplicar. O cronograma pode ter mudado; confira de novo e tente outra vez.</AlertDescription>
        </Alert>
      )}

      {!result || result.lateCount === 0 ? (
        <div className="grid justify-items-start gap-3 rounded-xl border border-dashed p-5">
          <p>Nada atrasado: todos os dias que já passaram estão concluídos.</p>
          <Button variant="outline" asChild>
            <Link href={base}>Voltar ao “Hoje”</Link>
          </Button>
        </div>
      ) : (
        <>
          <nav aria-label="Jeito de reorganizar" className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(STRATEGIES) as Strategy[]).map((key) => (
              <Link
                key={key}
                href={`${base}/cronograma/reorganizar?modo=${key}`}
                aria-current={key === strategy ? "page" : undefined}
                className={cn("grid gap-1 rounded-xl border bg-card p-4 hover:border-ring/60", key === strategy && "border-primary bg-primary/10 ring-1 ring-primary")}
              >
                <span className="font-semibold">{STRATEGIES[key].label}</span>
                <span className="text-sm text-muted-foreground">{STRATEGIES[key].text}</span>
              </Link>
            ))}
          </nav>

          <section aria-labelledby="o-que-muda" className="grid gap-4 rounded-xl border bg-card p-5">
            <h3 id="o-que-muda" className="font-sans text-lg font-semibold">
              O que muda
            </h3>
            <ul className="grid gap-1 text-[0.95rem]">
              <li>
                {result.lateCount === 1 ? "1 bloco atrasado" : `${result.lateCount} blocos atrasados`};{" "}
                {result.moves.length === 1 ? "1 bloco muda de dia" : `${result.moves.length} blocos mudam de dia`}.
              </li>
              {result.endBefore && result.endAfter && result.endAfter !== result.endBefore && (
                <li>
                  O último dia de estudo passa de {short(result.endBefore)} para <strong>{short(result.endAfter)}</strong>.
                </li>
              )}
              {pastExam && (
                <li className="font-medium text-destructive">
                  Atenção: o plano passa a terminar no dia da prova ou depois ({formatDate(examDate!)}). Considere “Encaixar” ou cortar temas.
                </li>
              )}
            </ul>

            {result.moves.length > 0 && (
              <ol className="grid gap-3">
                {[...byDate].map(([date, moves]) => (
                  <li key={date} className="grid gap-1.5">
                    <p className="text-sm font-semibold first-letter:uppercase">{formatDate(date, { weekday: "long", day: "numeric", month: "long" })}</p>
                    <ul className="grid gap-1.5">
                      {moves.map((move) => (
                        <li key={move.blockId} className="flex flex-wrap items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm">
                          <Badge variant="secondary">{move.discipline}</Badge>
                          <span className="min-w-32 flex-1 font-medium break-words">{move.title}</span>
                          <span className="ml-auto flex shrink-0 items-center gap-1 text-muted-foreground tabular-nums">
                            {short(move.from)} <ArrowRight className="size-3.5" aria-label="para" /> {short(move.to)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            )}

            {result.unplaced.length > 0 && (
              <div className="grid gap-1.5 rounded-lg bg-muted p-3 text-sm">
                <p className="font-medium">Não cabem nos próximos dias e ficam onde estão:</p>
                <ul className="list-disc pl-5">
                  {result.unplaced.map((block) => (
                    <li key={block.id}>
                      {block.title} <span className="text-muted-foreground">({block.discipline})</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <div className="flex flex-wrap gap-2">
            {result.moves.length > 0 && (
              <form action={applyReorganization.bind(null, myExam.id, strategy)}>
                <SubmitButton pendingText="Aplicando…">Aplicar ({STRATEGIES[strategy].label.toLowerCase()})</SubmitButton>
              </form>
            )}
            <Button variant="outline" asChild>
              <Link href={base}>Agora não</Link>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
