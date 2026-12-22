import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Play, Trash2, TriangleAlert } from "lucide-react";
import { ConfirmAction } from "@/components/confirm-action";
import { SubmitButton } from "@/components/forms";
import { MarkdownView } from "@/components/materials/markdown-view";
import { AnswerSheet } from "@/components/mocks/answer-sheet";
import { MockResult, durationText } from "@/components/mocks/mock-result";
import { MockRunner, type RunnerQuestion } from "@/components/mocks/mock-runner";
import { QuestionText } from "@/components/questions/question-body";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { getMyExam, isUuid } from "@/lib/exams/queries";
import { ANSWER_FORMATS } from "@/lib/exams/rules";
import { decodeShortages } from "@/lib/mocks/build";
import { KIND_LABELS, mockState, points } from "@/lib/mocks/model";
import { getMock, serverTime, sheetPdfUrl, type MockItem, type MockRow } from "@/lib/mocks/queries";
import { readMockRules } from "@/lib/mocks/score";
import { bookletUrls, getQuestions } from "@/lib/questions/queries";
import { createClient } from "@/lib/supabase/server";
import { deleteMock, startMock } from "../actions";

export const metadata: Metadata = { title: "Simulado" };

export default function MockPage({ params, searchParams }: PageProps<"/concursos/[id]/simulados/[mockId]">) {
  return (
    <Suspense fallback={<MockSkeleton />}>
      <MockContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function MockSkeleton() {
  return (
    <div className="grid gap-4" aria-label="Carregando">
      <Skeleton className="h-8 w-64 max-w-full" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

async function MockContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; mockId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [, { id, mockId }, query] = await Promise.all([requireUser(), params, searchParams]);
  if (!isUuid(mockId)) notFound();
  const myExam = await getMyExam(id);
  if (!myExam) notFound();
  let found = await getMock(mockId);
  if (!found || found.mock.user_exam_id !== myExam.id) notFound();

  // The time ran out with the page closed: finish now (the database grades), then show the result.
  if (mockState(found.mock, serverTime()) === "expired") {
    const supabase = await createClient();
    await supabase.rpc("finish_mock_exam", { target: mockId });
    found = await getMock(mockId);
    if (!found) notFound();
  }
  const { mock, items } = found;
  const state = mockState(mock, serverTime());

  return (
    <div className="grid gap-6">
      <Link
        href={`/concursos/${myExam.id}/simulados`}
        className="inline-flex min-h-10 w-fit items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden /> Simulados
      </Link>
      {state === "ready" && <MockIntro mock={mock} items={items} shortages={decodeShortages(String(query.faltaram ?? ""))} />}
      {state === "open" && <ExamMode mock={mock} items={items} />}
      {state === "finished" && <MockResult mock={mock} items={items} />}
    </div>
  );
}

function MockIntro({ mock, items, shortages }: { mock: MockRow; items: MockItem[]; shortages: number[] }) {
  const rules = readMockRules(mock.rules);
  const perBlock = rules.blocks.map((_, i) => items.filter((item) => (item.block < rules.blocks.length ? item.block : 0) === i).length);
  const missing = shortages.flatMap((n, i) => (n > 0 && rules.blocks[i] ? [{ name: rules.blocks[i].name, n }] : []));

  return (
    <div className="grid max-w-reading gap-6">
      <header className="grid gap-1">
        <p className="text-sm text-muted-foreground">{KIND_LABELS[mock.kind]}</p>
        <h2 className="text-2xl font-semibold">{mock.title}</h2>
      </header>

      {missing.length > 0 && (
        <div className="grid gap-1 rounded-xl border border-highlight bg-highlight/15 p-4" role="status">
          <p className="flex items-center gap-2 font-medium">
            <TriangleAlert className="size-4" aria-hidden /> O banco não tinha questões suficientes
          </p>
          <ul className="list-disc pl-6 text-sm">
            {missing.map((m) => (
              <li key={m.name}>
                Faltaram {m.n} {m.n === 1 ? "questão" : "questões"} de {m.name}.
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">O simulado ficou menor, e os mínimos foram ajustados na mesma proporção.</p>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-4 rounded-xl border bg-card p-4 sm:grid-cols-3">
        <div>
          <dt className="text-sm text-muted-foreground">Questões</dt>
          <dd className="text-xl font-semibold tabular-nums">{items.length}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Tempo</dt>
          <dd className="text-xl font-semibold">{durationText(mock.duration_minutes)}</dd>
        </div>
        {rules.minTotal !== null && (
          <div>
            <dt className="text-sm text-muted-foreground">Mínimo no total</dt>
            <dd className="text-xl font-semibold tabular-nums">{points(rules.minTotal)}</dd>
          </div>
        )}
      </dl>

      <ul className="grid gap-2">
        {rules.blocks.map((block, i) => (
          <li key={i} className="grid gap-0.5 rounded-lg border bg-card px-4 py-3">
            <span className="font-medium">
              {block.name} <span className="font-normal text-muted-foreground">· {perBlock[i]} {perBlock[i] === 1 ? "questão" : "questões"}</span>
            </span>
            <span className="text-sm text-muted-foreground">
              {ANSWER_FORMATS[block.format]} · peso {points(block.weight)} ·{" "}
              {block.penalty > 0 ? `cada erro desconta ${block.penalty === 1 ? "um acerto" : `${points(block.penalty)} acertos`}` : "erro não desconta"}
              {block.minScore !== null && ` · mínimo ${points(block.minScore)}`}
            </span>
          </li>
        ))}
      </ul>

      <div className="grid gap-2 text-[0.95rem]">
        <MarkdownView
          content={[
            mock.duration_minutes
              ? "- O cronômetro começa quando você clicar em **Começar** e **continua correndo se a página fechar**. No fim do tempo, o simulado é finalizado sozinho."
              : "- Sem cronômetro: finalize quando terminar.",
            "- Cada resposta é salva na hora. Dá para marcar questões para revisar e voltar a elas.",
            "- O gabarito, a explicação, a dúvida com a IA e o fórum só abrem depois de finalizar.",
          ].join("\n")}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <form action={startMock.bind(null, mock.user_exam_id, mock.id)}>
          <SubmitButton size="lg" pendingText="Começando…">
            <Play aria-hidden /> Começar agora
          </SubmitButton>
        </form>
        <ConfirmAction
          action={deleteMock.bind(null, mock.user_exam_id, mock.id)}
          trigger={
            <>
              <Trash2 aria-hidden /> Excluir
            </>
          }
          title="Excluir este simulado?"
          description="Ele ainda não começou. Você pode montar outro quando quiser."
          confirm="Excluir"
          pending="Excluindo…"
        />
      </div>
    </div>
  );
}

async function ExamMode({ mock, items }: { mock: MockRow; items: MockItem[] }) {
  const serverNow = serverTime();
  const sessionItems = items.map(({ id, position, block, choice, marked }) => ({ id, position, block, choice, marked }));

  if (mock.kind === "sheet") {
    const url = await sheetPdfUrl(mock);
    return (
      <AnswerSheet
        userExamId={mock.user_exam_id}
        mockId={mock.id}
        deadlineAt={mock.deadline_at}
        serverNow={serverNow}
        items={sessionItems}
        format={mock.sheet_format ?? "multiple_choice"}
        pdfUrl={url}
        pdfTitle={mock.title}
      />
    );
  }

  // withKey: false — nothing about the official answer reaches the page while the exam is open.
  const ids = items.flatMap((i) => (i.question_id ? [i.question_id] : []));
  const list = await getQuestions(ids, { withKey: false });
  const urls = await bookletUrls(list);
  const byId = new Map(list.map((q) => [q.id, q]));
  const questions: Record<string, RunnerQuestion> = {};
  for (const item of items) {
    const q = item.question_id ? byId.get(item.question_id) : undefined;
    if (!q) continue;
    questions[item.id] = {
      // The status note can tell an annulled question apart: left out until the result.
      body: <QuestionText question={{ ...q, statusNote: null }} bookletUrl={q.exam ? (urls[q.exam.bookletPath] ?? null) : null} />,
      options: q.options.map((o) => ({ letter: o.letter, content: q.format === "true_false" ? o.text : <MarkdownView content={o.text} /> })),
    };
  }

  return (
    <MockRunner
      userExamId={mock.user_exam_id}
      mockId={mock.id}
      deadlineAt={mock.deadline_at}
      serverNow={serverNow}
      items={sessionItems}
      blocks={readMockRules(mock.rules).blocks.map((b) => b.name)}
      questions={questions}
    />
  );
}
