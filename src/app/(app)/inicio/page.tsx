import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { BookOpenCheck, CalendarClock, CalendarDays, Check, CircleAlert, FileText, ListChecks, Plus } from "lucide-react";
import { listMyExams } from "@/lib/exams/queries";
import { getTodaySummaries, type TodaySummary } from "@/lib/schedule/queries";
import { SESSION_KINDS } from "@/lib/schedule/model";
import { countdownLabel, daysBetween, formatDate, todayIn } from "@/lib/dates";
import { requireUser } from "@/lib/auth/session";
import { EmptyState } from "@/components/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/notice";

export const metadata: Metadata = { title: "Início" };

export default function HomePage() {
  return (
    <div className="mx-auto max-w-page">
      <Suspense fallback={null}>
        <Notice />
      </Suspense>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent />
      </Suspense>
    </div>
  );
}

function greeting(timezone: string): string {
  const hour = Number(
    new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hourCycle: "h23", timeZone: timezone }).format(new Date()),
  );
  if (hour < 5) return "Boa noite";
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

async function HomeContent() {
  const user = await requireUser();
  const firstName = user.displayName.split(/\s+/)[0];
  const today = todayIn(user.timezone);
  const [exams, summaries] = await Promise.all([listMyExams(), getTodaySummaries(today)]);

  return (
    <>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid gap-1.5">
          <h1 className="text-3xl font-semibold md:text-4xl">
            {greeting(user.timezone)}, {firstName}
          </h1>
          <p className="text-muted-foreground">
            {exams.length ? "Seus concursos, do mais próximo ao mais distante." : "Tudo no site gira em torno dos concursos que você vai fazer."}
          </p>
        </div>
        {exams.length > 0 && (
          <Button asChild>
            <Link href="/concursos/novo">
              <Plus aria-hidden /> Novo concurso
            </Link>
          </Button>
        )}
      </div>

      {exams.length === 0 ? (
        <>
          <EmptyState
            icon={BookOpenCheck}
            title="Você ainda não tem concursos"
            action={
              <Button asChild>
                <Link href="/concursos/novo">Cadastrar concurso</Link>
              </Button>
            }
          >
            <p>Cadastre o concurso que vai fazer, as matérias do edital e os seus materiais.</p>
          </EmptyState>
          <HowItWorks />
        </>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {exams.map(({ id, exam, role }) => {
            const days = exam.examDate ? daysBetween(today, exam.examDate) : null;
            return (
              <li key={id} className="relative flex flex-col gap-2 rounded-xl border bg-card p-5 transition-colors focus-within:border-ring hover:border-ring/60">
                <p className="text-sm text-muted-foreground">
                  {role.name}
                  {exam.banca ? ` · ${exam.banca}` : ""}
                </p>
                <Link href={`/concursos/${id}`} className="font-heading text-xl font-semibold after:absolute after:inset-0 hover:underline focus-visible:outline-none">
                  {exam.title}
                </Link>
                <TodayLine summary={summaries.get(id) ?? null} />
                <p className="mt-auto flex items-center gap-2 pt-2 text-sm">
                  <CalendarClock className="size-4 text-primary" aria-hidden />
                  {exam.examDate && days !== null ? (
                    <span>
                      {formatDate(exam.examDate, { day: "numeric", month: "short", year: "numeric" })} ·{" "}
                      <strong className={days >= 0 ? "whitespace-nowrap rounded-sm bg-highlight/70 px-1 text-highlight-foreground" : undefined}>{countdownLabel(days)}</strong>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Data da prova não definida</span>
                  )}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function TodayLine({ summary }: { summary: TodaySummary | null }) {
  if (!summary) return <p className="text-sm text-muted-foreground">Sem cronograma ainda.</p>;
  const { session, late } = summary;
  let text = "Sem sessão hoje.";
  if (session?.kind === "rest") text = "Hoje: folga.";
  else if (session) {
    const title = session.title || SESSION_KINDS[session.kind];
    text = session.total ? `Hoje: ${title} · ${session.done}/${session.total} ${session.total === 1 ? "bloco" : "blocos"}` : `Hoje: ${title}`;
  }
  return (
    <div className="grid gap-1 rounded-lg bg-muted/60 px-3 py-2 text-sm">
      <p className="flex items-center gap-2">
        {session && session.total > 0 && session.done === session.total ? (
          <Check className="size-4 shrink-0 text-success" aria-label="Dia completo" />
        ) : (
          <CalendarDays className="size-4 shrink-0 text-primary" aria-hidden />
        )}
        <span className="min-w-0 truncate">{text}</span>
      </p>
      {late > 0 && (
        <p className="flex items-center gap-2 text-highlight-foreground dark:text-highlight">
          <CircleAlert className="size-4 shrink-0" aria-hidden />
          {late === 1 ? "1 bloco atrasado" : `${late} blocos atrasados`}
        </p>
      )}
    </div>
  );
}

function HowItWorks() {
  return (
    <section aria-labelledby="como-funciona" className="mt-10">
      <h2 id="como-funciona" className="mb-4 text-xl font-semibold">
        Como funciona
      </h2>
      <ol className="grid gap-3 md:grid-cols-3">
        {[
          { icon: FileText, title: "Edital", text: "Cadastre matérias, tópicos e regras da prova do seu cargo." },
          { icon: CalendarDays, title: "Cronograma", text: "Monte o plano com seus dias livres e siga o “Hoje”." },
          { icon: ListChecks, title: "Questões", text: "Resolva por tópico, marque as difíceis e revise seus erros." },
        ].map(({ icon: Icon, title, text }, index) => (
          <li key={title} className="flex gap-3 rounded-xl border bg-card p-4">
            <span className="font-heading text-2xl font-semibold text-primary" aria-hidden>
              {index + 1}
            </span>
            <div>
              <p className="flex items-center gap-2 font-semibold">
                <Icon className="size-4 text-muted-foreground" aria-hidden />
                {title}
              </p>
              <p className="text-sm text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div className="grid gap-6" aria-label="Carregando">
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}
