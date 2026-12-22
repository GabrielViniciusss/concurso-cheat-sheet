import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarDays, CircleAlert, SlidersHorizontal } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getTopics } from "@/lib/exams/queries";
import { addDays, daysBetween, formatDate, todayIn } from "@/lib/dates";
import { lateBlocks, progress } from "@/lib/schedule/model";
import { formatDaysOff } from "@/lib/schedule/preferences";
import { getPreferences, getSchedule, toPlan } from "@/lib/schedule/queries";
import { ScheduleList } from "@/components/schedule/schedule-list";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { aiAvailable } from "@/lib/ai";
import { loadExam } from "../exam-header";
import { addSession, createSchedule } from "./actions";
import { AddSessionForm, NewScheduleForm } from "./schedule-forms";

export const metadata: Metadata = { title: "Cronograma" };

// "Montar com a IA" waits for the AI inside the action.
export const maxDuration = 300;

export default function SchedulePage({ params }: PageProps<"/concursos/[id]/cronograma">) {
  return (
    <Suspense fallback={<ScheduleSkeleton />}>
      <ScheduleContent params={params} />
    </Suspense>
  );
}

async function ScheduleContent({ params }: { params: Promise<{ id: string }> }) {
  const [user, myExam] = await Promise.all([requireUser(), loadExam(params)]);
  const base = `/concursos/${myExam.id}`;
  const today = todayIn(user.timezone);
  const [schedule, preferences] = await Promise.all([getSchedule(myExam.id), getPreferences(myExam.id)]);

  if (!schedule) {
    const topics = await getTopics(myExam.role.id);
    const examDate = myExam.exam.examDate;
    const end = examDate && daysBetween(today, examDate) > 1 ? addDays(examDate, -1) : addDays(today, 89);
    const span = daysBetween(today, end);
    return (
      <div className="grid gap-6">
        <div className="grid max-w-2xl gap-2">
          <h2 className="text-2xl font-semibold">Montar o cronograma</h2>
          <p className="text-muted-foreground">
            Cada dia é uma sessão com até 3 temas, de preferência de matérias diferentes. Comece pelos dias em que você estuda; os temas
            você ajusta depois, dia a dia.
          </p>
        </div>
        <NewScheduleForm
          action={createSchedule.bind(null, myExam.id)}
          start={today}
          end={span > 365 ? addDays(today, 365) : end}
          topicCount={topics.length}
          withAi={aiAvailable()}
          defaults={{
            weekdays: preferences.weekdays,
            daysOff: formatDaysOff(preferences.daysOff),
            notes: preferences.notes,
          }}
        />
      </div>
    );
  }

  const sessions = schedule.sessions;
  const late = lateBlocks(toPlan(sessions), today);
  const { blocksDone, blocksTotal } = progress(sessions);
  const first = sessions[0]?.date;
  const last = sessions[sessions.length - 1]?.date;
  const nextFree = last && last >= today ? addDays(last, 1) : today;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-x-8">
      <div className="grid min-w-0 gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold">Cronograma</h2>
            <p className="text-sm text-muted-foreground">
              {first && last
                ? `${formatDate(first, { day: "numeric", month: "short" })} a ${formatDate(last, { day: "numeric", month: "short", year: "numeric" })} · `
                : ""}
              {blocksDone} de {blocksTotal} blocos concluídos
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href={base}>
                <CalendarDays aria-hidden /> Ver o “Hoje”
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={`${base}/cronograma/preferencias`}>
                <SlidersHorizontal aria-hidden /> Preferências
              </Link>
            </Button>
          </div>
        </div>

        {late.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-highlight bg-highlight/25 px-4 py-2.5 text-sm" role="status">
            <CircleAlert className="size-4 shrink-0 text-highlight-foreground dark:text-highlight" aria-hidden />
            <p className="flex-1">{late.length === 1 ? "1 bloco ficou para trás." : `${late.length} blocos ficaram para trás.`}</p>
            <Button size="sm" variant="outline" asChild>
              <Link href={`${base}/cronograma/reorganizar`}>Reorganizar</Link>
            </Button>
          </div>
        )}

        {sessions.length === 0 ? (
          <p className="rounded-xl border border-dashed p-5 text-muted-foreground">Nenhum dia no cronograma. Adicione o primeiro ao lado.</p>
        ) : (
          <ScheduleList sessions={sessions} today={today} href={(date) => `${base}/cronograma/${date}`} />
        )}
      </div>

      <aside className="grid gap-3 rounded-xl border bg-card p-4 lg:sticky lg:top-6" aria-labelledby="novo-dia">
        <h2 id="novo-dia" className="font-sans text-base font-semibold">
          Adicionar um dia
        </h2>
        <p className="text-sm text-muted-foreground">Para estender o plano ou marcar um simulado numa data que ainda não está nele.</p>
        <AddSessionForm action={addSession.bind(null, myExam.id)} defaultDate={nextFree} />
      </aside>
    </div>
  );
}

function ScheduleSkeleton() {
  return (
    <div className="grid gap-4" aria-label="Carregando">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
