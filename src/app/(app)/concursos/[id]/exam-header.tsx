import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarClock } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getMyExam, type MyExam } from "@/lib/exams/queries";
import { countdownLabel, daysBetween, formatDate, todayIn } from "@/lib/dates";
import { Badge } from "@/components/ui/badge";
import { CatalogMatchHint } from "@/components/radar/catalog-match";

export async function loadExam(params: Promise<{ id: string }>): Promise<MyExam> {
  const { id } = await params;
  const exam = await getMyExam(id);
  if (!exam) notFound();
  return exam;
}

export async function ExamHeader({ params }: { params: Promise<{ id: string }> }) {
  const [user, myExam] = await Promise.all([requireUser(), loadExam(params)]);
  const { exam, role } = myExam;
  const days = exam.examDate ? daysBetween(todayIn(user.timezone), exam.examDate) : null;

  return (
    <header className="mb-8 grid gap-2 border-b pb-6">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        <span>{role.name}</span>
        {exam.banca && (
          <>
            <span aria-hidden>·</span>
            <span>{exam.banca}</span>
          </>
        )}
        {!exam.isPublic && (
          <Badge variant="outline" className="ml-1">
            Cadastrado por você
          </Badge>
        )}
      </p>
      <h1 className="text-3xl font-semibold md:text-4xl">{exam.title}</h1>
      {exam.examDate && days !== null ? (
        <p className="flex items-center gap-2 text-[0.95rem]">
          <CalendarClock className="size-4 text-primary" aria-hidden />
          <span>
            Prova em {formatDate(exam.examDate)} ·{" "}
            <strong className={days >= 0 ? "whitespace-nowrap rounded-sm bg-highlight/70 px-1 font-semibold text-highlight-foreground" : undefined}>
              {countdownLabel(days)}
            </strong>
          </span>
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">Data da prova ainda não definida.</p>
      )}
      {!exam.isPublic && (
        <Suspense fallback={null}>
          <CatalogMatchHint examId={exam.id} userExamId={myExam.id} />
        </Suspense>
      )}
    </header>
  );
}

export function ExamHeaderSkeleton() {
  return (
    <div className="mb-8 grid gap-3 border-b pb-6" aria-label="Carregando">
      <div className="h-4 w-48 animate-pulse rounded bg-muted" />
      <div className="h-9 w-80 max-w-full animate-pulse rounded bg-muted" />
      <div className="h-5 w-64 animate-pulse rounded bg-muted" />
    </div>
  );
}
