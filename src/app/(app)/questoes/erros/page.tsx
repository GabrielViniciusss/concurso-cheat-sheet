import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, PartyPopper, Repeat } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { SubmitButton } from "@/components/forms";
import { PageHeader } from "@/components/page-header";
import { QuestionCard } from "@/components/questions/question-card";
import { ListSkeleton } from "@/components/questions/skeletons";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { bookletUrls, errorNotebook, getQuestions } from "@/lib/questions/queries";
import { listFromErrors } from "../actions";

export const metadata: Metadata = { title: "Caderno de erros" };
// Server actions here include "Perguntar à IA" on each question (AI call budget 50 s).
export const maxDuration = 60;

const PER_PAGE = 10;

export default function ErrorsPage({ searchParams }: PageProps<"/questoes/erros">) {
  return (
    <>
      <PageHeader title="Caderno de erros" description="Toda questão que você errou fica aqui, por matéria, até acertar ao refazer." />
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <Errors searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Errors({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [, query] = await Promise.all([requireUser(), searchParams]);
  const entries = await errorNotebook();
  if (!entries.length) {
    return (
      <EmptyState icon={PartyPopper} title="Nenhum erro por enquanto">
        Quando você errar uma questão, ela aparece aqui com a matéria e o assunto, para refazer depois.
      </EmptyState>
    );
  }
  const pending = entries.filter((e) => e.pending);
  const redone = entries.length - pending.length;
  // Matéria of every pending question, for the summary and the filter.
  const all = await getQuestions(pending.map((e) => e.questionId), { withKey: false });
  const bySubject = new Map<string, { name: string; count: number }>();
  for (const q of all) {
    const key = q.subject?.id ?? "none";
    const entry = bySubject.get(key) ?? { name: q.subject?.name ?? "Sem matéria", count: 0 };
    entry.count += 1;
    bySubject.set(key, entry);
  }
  const subject = typeof query.materia === "string" && (isUuid(query.materia) || query.materia === "none") ? query.materia : null;
  const shown = all.filter((q) => !subject || (q.subject?.id ?? "none") === subject);
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(query.pagina) || 1));
  const pageIds = shown.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((q) => q.id);
  const questions = await getQuestions(pageIds);
  const urls = await bookletUrls(questions);
  const href = (p: number, s: string | null = subject) => {
    const params = new URLSearchParams();
    if (s) params.set("materia", s);
    if (p > 1) params.set("pagina", String(p));
    const q = params.toString();
    return q ? `/questoes/erros?${q}` : "/questoes/erros";
  };
  const wrongCount = new Map(entries.map((e) => [e.questionId, e.wrongCount]));

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground">
          {pending.length} para refazer{redone > 0 && ` · ${redone} já refeitas e acertadas`}
        </p>
        {pending.length > 0 && (
          <form action={listFromErrors}>
            <SubmitButton pendingText="Criando…">
              <Repeat aria-hidden /> Refazer em uma lista
            </SubmitButton>
          </form>
        )}
      </div>

      {bySubject.size > 0 && (
        <nav aria-label="Matérias" className="flex flex-wrap gap-2">
          <Link
            href={href(1, null)}
            aria-current={!subject ? "page" : undefined}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-medium hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
          >
            Todas <span className="tabular-nums opacity-80">{pending.length}</span>
          </Link>
          {[...bySubject.entries()].map(([key, s]) => (
            <Link
              key={key}
              href={href(1, key)}
              aria-current={subject === key ? "page" : undefined}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-medium hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
            >
              {s.name} <span className="tabular-nums opacity-80">{s.count}</span>
            </Link>
          ))}
        </nav>
      )}

      {pending.length === 0 ? (
        <EmptyState icon={PartyPopper} title="Tudo refeito">
          Você refez e acertou todas as questões que tinha errado.
        </EmptyState>
      ) : (
        <ol className="grid gap-4">
          {questions.map((question) => (
            <li key={question.id} className="grid gap-1.5">
              <p className="text-sm text-muted-foreground">
                Errou {wrongCount.get(question.id) === 1 ? "1 vez" : `${wrongCount.get(question.id)} vezes`}
              </p>
              <QuestionCard question={question} bookletUrl={question.exam ? urls[question.exam.bookletPath] : null} initial={null} />
            </li>
          ))}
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
