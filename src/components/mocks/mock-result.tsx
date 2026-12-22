import Link from "next/link";
import { ArrowRight, Ban, CircleCheck, CircleHelp, CircleMinus, CircleX, Flag, ListPlus, Plus, Trash2 } from "lucide-react";
import { ConfirmAction } from "@/components/confirm-action";
import { SubmitButton } from "@/components/forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createMockErrorList, deleteMock, saveSheetKey } from "@/app/(app)/concursos/[id]/simulados/actions";
import { formatDuration } from "@/lib/exams/rules";
import { keyToText, points, spent } from "@/lib/mocks/model";
import { examQuestionsByNumber, type MockItem, type MockRow } from "@/lib/mocks/queries";
import { readMockRules, scoreMock, type BlockScore } from "@/lib/mocks/score";
import { answerLabel, type QuestionFormat } from "@/lib/questions/model";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { KeyForm } from "./key-form";

type Row = { item: MockItem; questionId: string | null; subject: string | null; format: QuestionFormat };

async function rowsOf(mock: MockRow, items: MockItem[]): Promise<Row[]> {
  const fallback: QuestionFormat = mock.sheet_format ?? readMockRules(mock.rules).blocks[0]?.format ?? "multiple_choice";
  if (mock.kind === "sheet") {
    const byNumber = mock.prior_exam_id ? await examQuestionsByNumber(mock.prior_exam_id) : null;
    return items.map((item) => {
      const q = byNumber?.get(item.position);
      return { item, questionId: q?.id ?? null, subject: q?.subject ?? null, format: fallback };
    });
  }
  const ids = items.flatMap((i) => (i.question_id ? [i.question_id] : []));
  const supabase = await createClient();
  const { data } = ids.length ? await supabase.from("questions").select("id, format, subject:subjects ( name )").in("id", ids) : { data: [] };
  const info = new Map(((data ?? []) as unknown as { id: string; format: QuestionFormat; subject: { name: string } | null }[]).map((q) => [q.id, q]));
  return items.map((item) => {
    const q = item.question_id ? info.get(item.question_id) : undefined;
    return { item, questionId: item.question_id, subject: q?.subject?.name ?? null, format: q?.format ?? fallback };
  });
}

function outcome(item: MockItem) {
  if (item.annulled) return { label: "Anulada (ponto para todos)", Icon: Ban, tone: "text-muted-foreground" };
  if (!item.answer) return { label: "Sem gabarito", Icon: CircleHelp, tone: "text-muted-foreground" };
  if (!item.choice) return { label: "Em branco", Icon: CircleMinus, tone: "text-muted-foreground" };
  if (item.choice === item.answer) return { label: "Certa", Icon: CircleCheck, tone: "text-success" };
  return { label: "Errada", Icon: CircleX, tone: "text-destructive" };
}

function PassedBadge({ passed }: { passed: boolean | null }) {
  if (passed === null) return null;
  return passed ? (
    <Badge className="bg-success text-success-foreground">Atingiu o mínimo</Badge>
  ) : (
    <Badge variant="destructive">Abaixo do mínimo</Badge>
  );
}

function BlockCard({ block, penalty, weight }: { block: BlockScore; penalty: number; weight: number }) {
  return (
    <li className="grid gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-semibold">{block.name}</h3>
        <PassedBadge passed={block.passed} />
      </div>
      <p className="text-2xl font-semibold tabular-nums">
        {points(block.score)} <span className="text-base font-normal text-muted-foreground">de {points(block.max)}</span>
      </p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground">Questões</dt>
          <dd className="tabular-nums">{block.questions}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Certas</dt>
          <dd className="tabular-nums">{block.correct}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Erradas</dt>
          <dd className="tabular-nums">{block.wrong}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Em branco</dt>
          <dd className="tabular-nums">{block.blank}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Anuladas</dt>
          <dd className="tabular-nums">{block.annulled}</dd>
        </div>
        {block.unknown > 0 && (
          <div>
            <dt className="text-muted-foreground">Sem gabarito</dt>
            <dd className="tabular-nums">{block.unknown}</dd>
          </div>
        )}
      </dl>
      <p className="text-sm text-muted-foreground">
        Peso {points(weight)}
        {penalty > 0 ? ` · cada erro desconta ${penalty === 1 ? "um acerto" : `${points(penalty)} acerto${penalty > 1 ? "s" : ""}`}` : " · erro não desconta"}
        {block.minScore !== null && ` · mínimo ${points(block.minScore)}`}
      </p>
    </li>
  );
}

/** The finished simulado: score per block and in all, against the minimums; every question with the official answer. */
export async function MockResult({ mock, items }: { mock: MockRow; items: MockItem[] }) {
  const rules = readMockRules(mock.rules);
  const score = scoreMock(rules, items);
  const rows = await rowsOf(mock, items);
  const wrongIds = [...new Set(rows.filter((r) => r.item.correct === false && r.questionId).map((r) => r.questionId!))];
  const used = mock.started_at && mock.finished_at ? new Date(mock.finished_at).getTime() - new Date(mock.started_at).getTime() : null;
  const ownSheet = mock.kind === "sheet" && !mock.prior_exam_id;
  const keyAction = saveSheetKey.bind(null, mock.user_exam_id, mock.id);
  const byBlock = rules.blocks.map((block, index) => ({ block, rows: rows.filter((r) => (r.item.block < rules.blocks.length ? r.item.block : 0) === index) }));

  return (
    <div className="grid gap-8">
      <section aria-labelledby="result-title" className="grid gap-4 rounded-xl border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <p className="text-sm text-muted-foreground">Resultado</p>
            <h2 id="result-title" className="text-xl font-semibold">
              {mock.title}
            </h2>
          </div>
          <PassedBadge passed={score.passed} />
        </div>
        <p className="text-4xl font-semibold tabular-nums">
          {points(score.score)} <span className="text-xl font-normal text-muted-foreground">de {points(score.max)} pontos</span>
        </p>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Certas</dt>
            <dd className="text-lg font-medium tabular-nums">{score.correct}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Erradas</dt>
            <dd className="text-lg font-medium tabular-nums">{score.wrong}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Em branco</dt>
            <dd className="text-lg font-medium tabular-nums">{score.blank}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Tempo</dt>
            <dd className="text-lg font-medium tabular-nums">
              {used === null ? "—" : spent(used)}
              {mock.duration_minutes && <span className="text-sm font-normal text-muted-foreground"> de {formatDuration(mock.duration_minutes)}</span>}
            </dd>
          </div>
        </dl>
        {score.minTotal !== null && (
          <p className="text-sm">
            Mínimo no total: <strong className="tabular-nums">{points(score.minTotal)}</strong>
            {score.score >= score.minTotal ? " — atingido." : ` — faltaram ${points(score.minTotal - score.score)} pontos.`}
          </p>
        )}
        {score.annulled > 0 && <p className="text-sm text-muted-foreground">{score.annulled} anulada(s): contam como ponto para todos, como fazem as bancas.</p>}
        <div className="flex flex-wrap gap-2 border-t pt-4">
          {wrongIds.length > 0 && (
            <form action={createMockErrorList.bind(null, mock.user_exam_id, mock.id)}>
              <SubmitButton pendingText="Criando…">
                <ListPlus aria-hidden /> Criar lista com os erros ({wrongIds.length})
              </SubmitButton>
            </form>
          )}
          <Button variant="outline" asChild>
            <Link href={`/concursos/${mock.user_exam_id}/simulados/novo`}>
              <Plus aria-hidden /> Novo simulado
            </Link>
          </Button>
          <ConfirmAction
            action={deleteMock.bind(null, mock.user_exam_id, mock.id)}
            trigger={
              <>
                <Trash2 aria-hidden /> Excluir
              </>
            }
            title="Excluir este simulado?"
            description="O resultado sai do histórico. As respostas às questões do banco continuam no seu histórico de questões."
            confirm="Excluir"
            pending="Excluindo…"
          />
        </div>
      </section>

      {score.unknown > 0 && (
        <section aria-labelledby="unknown-title" className="grid gap-3 rounded-xl border border-highlight bg-highlight/15 p-4 sm:p-6">
          <h2 id="unknown-title" className="font-semibold">
            {score.unknown} {score.unknown === 1 ? "questão sem gabarito" : "questões sem gabarito"}: fora da nota
          </h2>
          {ownSheet ? (
            <p className="text-sm">Digite ou cole o gabarito oficial e a nota é recalculada.</p>
          ) : (
            <p className="text-sm">O banco não tem o gabarito dessas questões desta prova (questões que não foram extraídas). Elas não contam na nota.</p>
          )}
          {ownSheet && <KeyForm action={keyAction} initial={keyToText(mock.sheet_key)} count={items.length} />}
        </section>
      )}
      {ownSheet && score.unknown === 0 && (
        <details className="rounded-xl border bg-card p-4">
          <summary className="inline-flex min-h-10 cursor-pointer items-center font-medium">Corrigir o gabarito</summary>
          <div className="mt-3">
            <KeyForm action={keyAction} initial={keyToText(mock.sheet_key)} count={items.length} />
          </div>
        </details>
      )}

      <section aria-labelledby="blocks-title" className="grid gap-3">
        <h2 id="blocks-title" className="text-lg font-semibold">
          Por bloco
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {score.blocks.map((block, i) => (
            <BlockCard key={i} block={block} penalty={rules.blocks[i].penalty} weight={rules.blocks[i].weight} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="questions-title" className="grid gap-4">
        <div className="grid gap-1">
          <h2 id="questions-title" className="text-lg font-semibold">
            Questão a questão
          </h2>
          <p className="text-sm text-muted-foreground">Abra a questão para ver a explicação, tirar dúvida com a IA ou anotar.</p>
        </div>
        {byBlock.map(({ block, rows: blockRows }, index) =>
          blockRows.length === 0 ? null : (
            <div key={index} className="grid gap-2">
              {rules.blocks.length > 1 && <h3 className="font-medium">{block.name}</h3>}
              <ol className="grid gap-1.5">
                {blockRows.map(({ item, questionId, subject, format }) => {
                  const { label, Icon, tone } = outcome(item);
                  return (
                    <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border bg-card px-3 py-2">
                      <span className="w-10 font-semibold tabular-nums">{item.position}</span>
                      <span className={cn("inline-flex min-w-32 items-center gap-1.5 text-sm font-medium", tone)}>
                        <Icon className="size-4" aria-hidden /> {label}
                      </span>
                      <span className="text-sm">
                        Sua: <strong>{answerLabel(format, item.choice)}</strong> · Gabarito:{" "}
                        <strong>{item.annulled ? "anulada" : answerLabel(format, item.answer)}</strong>
                      </span>
                      {item.marked && (
                        <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                          <Flag className="size-3.5" aria-hidden /> marcada
                        </span>
                      )}
                      {subject && <span className="text-sm text-muted-foreground">{subject}</span>}
                      {questionId && (
                        <Link
                          href={`/questoes/${questionId}`}
                          className="ml-auto inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary hover:underline"
                        >
                          Ver questão <ArrowRight className="size-3.5" aria-hidden />
                          <span className="sr-only"> {item.position}</span>
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          ),
        )}
      </section>
    </div>
  );
}

export function durationText(minutes: number | null) {
  return minutes ? formatDuration(minutes) : "Sem cronômetro";
}
