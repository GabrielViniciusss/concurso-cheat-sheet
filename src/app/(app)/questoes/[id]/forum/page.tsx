import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, EyeOff, Lock, MessagesSquare } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { ForumSkeleton, SortLinks } from "@/components/forum/forum-bits";
import { NewQuestionPostForm } from "@/components/forum/post-forms";
import { ForumThreadView } from "@/components/forum/thread";
import { QuestionSource } from "@/components/questions/question-body";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { excerpt, parseSort, SORT_PARAMS, sortThreads, type ForumSort } from "@/lib/forum/model";
import { postedInQuestionForum, questionForum } from "@/lib/forum/queries";
import { getQuestion } from "@/lib/questions/queries";

export const metadata: Metadata = { title: "Fórum da questão" };

export default function QuestionForumPage({ params, searchParams }: PageProps<"/questoes/[id]/forum">) {
  return (
    <div className="mx-auto grid max-w-reading gap-6">
      <Suspense fallback={<ForumSkeleton />}>
        <QuestionForum params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function QuestionForum({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [user, { id }, query] = await Promise.all([requireUser(), params, searchParams]);
  if (!isUuid(id)) notFound();
  const question = await getQuestion(id);
  if (!question) notFound();
  const sort = parseSort(query.ordem, "useful");
  const reveal = query.mostrar === "1";
  const title = question.number ? `Fórum da questão ${question.number}` : "Fórum da questão";

  const header = (
    <header className="grid gap-3">
      <Link href={`/questoes/${id}`} className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Voltar à questão
      </Link>
      <h1 className="text-3xl font-semibold">{title}</h1>
      <div className="grid gap-2 rounded-xl border bg-muted/40 p-4">
        <QuestionSource question={question} />
        <p className="text-sm">{excerpt(question.statement, 280)}</p>
      </div>
    </header>
  );

  if (!question.shared) {
    return (
      <>
        {header}
        {question.origin === "ai" ? (
          <EmptyState icon={Lock} title={question.review === "rejected" ? "Esta inédita não tem fórum" : "O fórum abre depois da revisão"}>
            {question.review === "rejected"
              ? "Ela foi recusada na revisão e não entrou no banco compartilhado."
              : "Inéditas entram no banco de todos quando um administrador as revisa. Até lá, só quem gerou a questão a vê."}
          </EmptyState>
        ) : (
          <EmptyState icon={Lock} title="Esta questão não tem fórum">
            Só as questões do banco compartilhado têm fórum. Questões que você cadastrou ficam só com você.
          </EmptyState>
        )}
      </>
    );
  }

  // Hidden until the person answers, so the discussion does not give the answer away. Whoever already wrote here
  // (and follows a reply notice back) sees it.
  if (question.mine.answers === 0 && !reveal && !(await postedInQuestionForum(id, user.id))) {
    return (
      <>
        {header}
        <EmptyState
          icon={EyeOff}
          title="Responda antes de ver o fórum"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild>
                <Link href={`/questoes/${id}`}>Responder a questão</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href={`/questoes/${id}/forum?mostrar=1`}>Mostrar mesmo assim</Link>
              </Button>
            </div>
          }
        >
          A discussão costuma falar da resposta. Ela fica escondida até você responder, para não estragar o exercício.
        </EmptyState>
      </>
    );
  }

  const threads = sortThreads(await questionForum(id), sort);
  const href = (next: ForumSort) => {
    const params = new URLSearchParams();
    if (reveal) params.set("mostrar", "1");
    params.set("ordem", SORT_PARAMS[next]);
    return `/questoes/${id}/forum?${params}`;
  };

  return (
    <>
      {header}
      <p className="text-sm text-muted-foreground">
        A mesma discussão para todo mundo que resolve esta questão, em qualquer concurso. Aparece só seu nome de exibição.
      </p>
      <NewQuestionPostForm questionId={id} />
      {threads.length === 0 ? (
        <EmptyState icon={MessagesSquare} title="Ninguém publicou ainda">
          Comece a discussão: explique seu raciocínio, aponte uma pegadinha ou pergunte o que ficou confuso.
        </EmptyState>
      ) : (
        <section aria-labelledby="forum-posts" className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="forum-posts" className="text-lg font-semibold">
              {threads.length === 1 ? "1 discussão" : `${threads.length} discussões`}
            </h2>
            <SortLinks sort={sort} href={href} />
          </div>
          <ol className="grid gap-6">
            {threads.map((thread) => (
              <li key={thread.root.id}>
                <ForumThreadView thread={thread} isAdmin={user.isAdmin} />
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}
