import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, CalendarPlus, ChevronLeft, ChevronRight, RotateCcw, Trash2 } from "lucide-react";
import { ConfirmAction } from "@/components/confirm-action";
import { EmptyState } from "@/components/empty-state";
import { QuestionCard } from "@/components/questions/question-card";
import { ListSkeleton } from "@/components/questions/skeletons";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { todayIn } from "@/lib/dates";
import { bookletUrls, getList, getQuestions, listAnswers, scheduleTargets } from "@/lib/questions/queries";
import { deleteList, resetList } from "../../actions";
import { RenameList } from "./rename-list";
import { ScheduleListForm } from "./schedule-list";

export const metadata: Metadata = { title: "Lista de questões" };
// Server actions here include "Perguntar à IA" on each question (AI call budget 50 s).
export const maxDuration = 60;

const PER_PAGE = 10;

export default function ListPage({ params, searchParams }: PageProps<"/questoes/listas/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={3} />}>
      <ListContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ListContent({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, { id }, query] = await Promise.all([requireUser(), params, searchParams]);
  if (!isUuid(id)) notFound();
  const list = await getList(id);
  if (!list) notFound();
  const pages = Math.max(1, Math.ceil(list.ids.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(query.pagina) || 1));
  const pageIds = list.ids.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const [questions, answers, targets] = await Promise.all([getQuestions(pageIds), listAnswers([list.id]), scheduleTargets()]);
  const urls = await bookletUrls(questions);
  const answered = list.ids.filter((qid) => answers.has(`${list.id}:${qid}`));
  const correct = answered.filter((qid) => answers.get(`${list.id}:${qid}`)?.correct).length;
  const href = (p: number) => (p > 1 ? `/questoes/listas/${list.id}?pagina=${p}` : `/questoes/listas/${list.id}`);

  return (
    <div className="grid gap-6">
      <Link href="/questoes/listas" className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Listas
      </Link>
      <header className="grid gap-3">
        <h1 className="text-3xl font-semibold break-words md:text-4xl">{list.name}</h1>
        <p className="text-muted-foreground" aria-live="polite">
          {list.ids.length} {list.ids.length === 1 ? "questão" : "questões"} · {answered.length} respondidas · {correct} certas
        </p>
        <div className="flex flex-wrap gap-2">
          <RenameList listId={list.id} name={list.name} />
          {answered.length > 0 && (
            <ConfirmAction
              action={resetList.bind(null, list.id)}
              destructive={false}
              trigger={
                <>
                  <RotateCcw aria-hidden /> Zerar a lista
                </>
              }
              title="Zerar esta lista?"
              description="As questões voltam a aparecer sem resposta para você refazer. Seu histórico, o caderno de erros e o ranking não mudam."
              confirm="Zerar"
              pending="Zerando…"
            />
          )}
          <ConfirmAction
            action={deleteList.bind(null, list.id)}
            trigger={
              <>
                <Trash2 aria-hidden /> Excluir
              </>
            }
            title="Excluir esta lista?"
            description="A lista some, mas as questões continuam no banco e suas respostas continuam no histórico."
            confirm="Excluir lista"
            pending="Excluindo…"
          />
        </div>
        {targets.length > 0 && list.ids.length > 0 && (
          <details className="rounded-xl border bg-card">
            <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-medium">
              <CalendarPlus className="size-4.5 text-primary" aria-hidden /> Pôr no cronograma
            </summary>
            <div className="border-t p-4">
              <ScheduleListForm listId={list.id} targets={targets} today={todayIn(user.timezone)} current={list.userExamId} />
            </div>
          </details>
        )}
      </header>

      {questions.length === 0 ? (
        <EmptyState icon={ArrowLeft} title="Lista vazia">
          As questões desta lista não estão mais disponíveis.
        </EmptyState>
      ) : (
        <ol className="grid gap-4">
          {questions.map((question) => {
            const position = list.ids.indexOf(question.id) + 1;
            const mine = answers.get(`${list.id}:${question.id}`);
            return (
              <li key={question.id}>
                <QuestionCard
                  question={question}
                  bookletUrl={question.exam ? urls[question.exam.bookletPath] : null}
                  listId={list.id}
                  heading={`Questão ${position} de ${list.ids.length}`}
                  initial={
                    mine && question.key
                      ? { choice: mine.choice, correct: mine.correct, answer: question.key.answer, explanation: question.key.explanation }
                      : null
                  }
                />
              </li>
            );
          })}
        </ol>
      )}

      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-between gap-3">
          {page > 1 ? (
            <Button variant="outline" asChild>
              <Link href={href(page - 1)}>
                <ChevronLeft aria-hidden /> Anteriores
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            Página {page} de {pages}
          </span>
          {page < pages ? (
            <Button variant="outline" asChild>
              <Link href={href(page + 1)}>
                Próximas <ChevronRight aria-hidden />
              </Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
