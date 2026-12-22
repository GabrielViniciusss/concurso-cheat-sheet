import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, CircleAlert, Coffee, Pencil } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { formatDate, isIsoDate, todayIn } from "@/lib/dates";
import { lateBlocks, pickDay, progress, SESSION_KINDS } from "@/lib/schedule/model";
import { getSchedule, toPlan, type Session } from "@/lib/schedule/queries";
import { listProgress } from "@/lib/questions/queries";
import { BlockCard, practiceLink } from "@/components/schedule/block-card";
import { ScheduleList } from "@/components/schedule/schedule-list";
import { WeekStrip } from "@/components/schedule/week-strip";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { setBlockDone } from "./cronograma/actions";
import { aiAvailable } from "@/lib/ai";
import { loadExam } from "./exam-header";

export const metadata: Metadata = { title: "Hoje" };

export default function TodayPage({ params, searchParams }: PageProps<"/concursos/[id]">) {
  return (
    <Suspense fallback={<TodaySkeleton />}>
      <Today params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function ProgressBar({ sessions }: { sessions: Session[] }) {
  const { blocksDone, blocksTotal, sessionsDone, sessionsTotal } = progress(sessions);
  const share = blocksTotal ? blocksDone / blocksTotal : 0;
  return (
    <section aria-label="Progresso" className="grid gap-2 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <p>
          <strong className="font-semibold">{blocksDone}</strong> de {blocksTotal} {blocksTotal === 1 ? "bloco concluído" : "blocos concluídos"}
        </p>
        <p className="text-muted-foreground">
          {sessionsDone} de {sessionsTotal} {sessionsTotal === 1 ? "dia completo" : "dias completos"}
        </p>
      </div>
      <div
        className="h-2.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Blocos concluídos"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
      >
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${share * 100}%` }} />
      </div>
    </section>
  );
}

async function Today({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, myExam, query] = await Promise.all([requireUser(), loadExam(params), searchParams]);
  const base = `/concursos/${myExam.id}`;
  const schedule = await getSchedule(myExam.id);
  const today = todayIn(user.timezone);

  if (!schedule || schedule.sessions.length === 0) {
    return (
      <EmptyState
        icon={CalendarPlus}
        title={schedule ? "Seu cronograma não tem nenhum dia" : "Monte seu cronograma"}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href={`${base}/cronograma`}>{schedule ? "Abrir cronograma" : "Montar cronograma"}</Link>
            </Button>
            {aiAvailable() && !schedule && (
              <Button variant="outline" asChild>
                <Link href={`${base}/preparar`}>Preparar com IA</Link>
              </Button>
            )}
          </div>
        }
      >
        <p>
          O “Hoje” mostra o que estudar em cada dia: matérias, leituras com as seções exatas e o que já foi feito. Escolha seus dias de
          estudo e comece vazio, já preenchido com os tópicos do edital ou com um plano proposto pela IA.
        </p>
      </EmptyState>
    );
  }

  const requested = typeof query.dia === "string" && isIsoDate(query.dia) ? query.dia : null;
  const day = pickDay(schedule.sessions, today, requested)!;
  const session = day.session;
  const late = lateBlocks(toPlan(schedule.sessions), today);
  const dayHref = (date: string) => (date === today ? base : `${base}?dia=${date}`);
  const longDate = formatDate(session.date, { weekday: "long", day: "numeric", month: "long" });
  const lists = session.blocks.flatMap((block) => (block.list ? [block.list] : []));
  const progress = await listProgress(
    lists.map((l) => l.id),
    Object.fromEntries(lists.map((l) => [l.id, l.count])),
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-x-8">
      <div className="lg:col-span-2">
        <ProgressBar sessions={schedule.sessions} />
      </div>

      <div className="grid gap-4 lg:col-start-1">
        {late.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-highlight bg-highlight/25 px-4 py-2.5 text-sm" role="status">
            <CircleAlert className="size-4 shrink-0 text-highlight-foreground dark:text-highlight" aria-hidden />
            <p className="flex-1">
              {late.length === 1 ? "1 bloco ficou para trás." : `${late.length} blocos ficaram para trás.`}
            </p>
            <Button size="sm" variant="outline" asChild>
              <Link href={`${base}/cronograma/reorganizar`}>Reorganizar</Link>
            </Button>
          </div>
        )}

        <section aria-labelledby="sessao-do-dia" className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-muted-foreground first-letter:uppercase">
              {session.date === today ? `Hoje, ${longDate}` : longDate}
            </p>
            <nav aria-label="Dias" className="flex gap-1.5">
              {day.previous ? (
                <Button variant="outline" size="sm" asChild>
                  <Link href={dayHref(day.previous)}>
                    <ChevronLeft aria-hidden /> Anterior
                  </Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  <ChevronLeft aria-hidden /> Anterior
                </Button>
              )}
              <Button variant={day.state === "today" ? "secondary" : "outline"} size="sm" asChild>
                <Link href={base} aria-current={day.state === "today" ? "date" : undefined}>
                  Hoje
                </Link>
              </Button>
              {day.next ? (
                <Button variant="outline" size="sm" asChild>
                  <Link href={dayHref(day.next)}>
                    Próxima <ChevronRight aria-hidden />
                  </Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Próxima <ChevronRight aria-hidden />
                </Button>
              )}
            </nav>
          </div>

          {day.state === "before-start" && (
            <p className="rounded-lg bg-muted px-4 py-2.5 text-sm">
              Seu cronograma começa {day.daysToStart === 1 ? "amanhã" : `em ${day.daysToStart} dias`}. Este é o primeiro dia.
            </p>
          )}
          {day.state === "no-session-today" && (
            <p className="rounded-lg bg-muted px-4 py-2.5 text-sm">Hoje não tem sessão no cronograma. Esta é a próxima.</p>
          )}
          {day.state === "after-end" && (
            <p className="rounded-lg bg-muted px-4 py-2.5 text-sm">O cronograma terminou. Este foi o último dia; acrescente dias no cronograma se quiser continuar.</p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <h2 id="sessao-do-dia" className="text-2xl font-semibold">
              {session.kind === "rest" ? "Folga" : session.title || "Dia de estudo"}
            </h2>
            {session.kind !== "study" && session.kind !== "rest" && <Badge variant="secondary">{SESSION_KINDS[session.kind]}</Badge>}
          </div>

          {session.kind === "rest" ? (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Coffee className="size-4" aria-hidden /> Dia de descanso. Volte amanhã com a cabeça fresca.
            </p>
          ) : session.blocks.length === 0 ? (
            <div className="grid justify-items-start gap-3 rounded-xl border border-dashed p-5 text-muted-foreground">
              <p>Nenhum tema neste dia ainda.</p>
              <Button variant="outline" asChild>
                <Link href={`${base}/cronograma/${session.date}`}>Adicionar bloco</Link>
              </Button>
            </div>
          ) : (
            <div className="grid gap-3">
              {session.blocks.map((block) => (
                <BlockCard
                  key={block.id}
                  block={block}
                  onDone={setBlockDone.bind(null, myExam.id, block.id)}
                  listProgress={block.list ? progress[block.list.id] : undefined}
                  practice={practiceLink(block, session.kind, base)}
                />
              ))}
            </div>
          )}

          <Link href={`${base}/cronograma/${session.date}`} className="flex min-h-10 items-center gap-1.5 self-start text-sm text-primary underline-offset-3 hover:underline">
            <Pencil className="size-3.5" aria-hidden /> Editar este dia
          </Link>
        </section>
      </div>

      <aside className="grid content-start gap-4 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-2" aria-label="Semana">
        <WeekStrip sessions={schedule.sessions} shown={session.date} today={today} href={dayHref} />
      </aside>

      <details className="group rounded-xl border bg-card lg:col-start-1">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-4 font-medium">
          Cronograma completo
          <span className="text-sm font-normal text-muted-foreground">
            {schedule.sessions.length} {schedule.sessions.length === 1 ? "dia" : "dias"}
          </span>
        </summary>
        <div className="border-t p-3 md:p-4">
          <ScheduleList sessions={schedule.sessions} today={today} href={dayHref} current={session.date} />
          <Button variant="outline" asChild className="mt-4">
            <Link href={`${base}/cronograma`}>Editar cronograma</Link>
          </Button>
        </div>
      </details>
    </div>
  );
}

function TodaySkeleton() {
  return (
    <div className="grid gap-4" aria-label="Carregando">
      <Skeleton className="h-16 rounded-xl" />
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-40 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </div>
  );
}
