import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Info, Trash2 } from "lucide-react";
import { ConfirmAction } from "@/components/confirm-action";
import { CorrectionView } from "@/components/essays/correction-view";
import { CorrectButton, RewriteButton } from "@/components/essays/essay-ai";
import { EssayWriter } from "@/components/essays/essay-writer";
import { MarkedText } from "@/components/essays/marked-text";
import { RubricList } from "@/components/essays/rubric-list";
import { SelfCheck } from "@/components/essays/self-check";
import { MarkdownView } from "@/components/materials/markdown-view";
import { Skeleton } from "@/components/ui/skeleton";
import { aiAvailable } from "@/lib/ai";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { countWords, elapsedSeconds, estimateLines, formatMinutes, formatScore, lineStatus, type Rubric } from "@/lib/essays/model";
import { getAttempt, type EssayPrompt } from "@/lib/essays/queries";
import { loadExam } from "../../../exam-header";
import { correctWithAi, deleteAttempt, rewriteWithAi, saveAttemptText, submitAttempt } from "../../actions";

export const metadata: Metadata = { title: "Tentativa de discursiva" };
// "Corrigir com IA" and "Ver versão reescrita" wait for the heavy model (budget 250 s).
export const maxDuration = 300;

export default function EssayAttemptPage({ params }: PageProps<"/concursos/[id]/discursiva/tentativa/[attemptId]">) {
  return (
    <Suspense fallback={<AttemptSkeleton />}>
      <Attempt params={params} />
    </Suspense>
  );
}

function AttemptSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]" aria-label="Carregando">
      <Skeleton className="h-72 rounded-xl" />
      <Skeleton className="h-[60dvh] rounded-xl" />
    </div>
  );
}

function ThemePanel({ prompt, open }: { prompt: EssayPrompt; open: boolean }) {
  return (
    <details open={open} className="group rounded-xl border bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Tema</summary>
      <div className="max-h-[70dvh] overflow-y-auto border-t px-4 py-3">
        <MarkdownView content={prompt.statement} />
      </div>
    </details>
  );
}

function RubricPanel({ rubric }: { rubric: Rubric }) {
  return (
    <details className="rounded-xl border bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Espelho (como o corretor avalia)</summary>
      <div className="border-t px-4 py-3">
        <RubricList rubric={rubric} />
      </div>
    </details>
  );
}

async function Attempt({ params }: { params: Promise<{ id: string; attemptId: string }> }) {
  const { attemptId } = await params;
  const [user, myExam, attempt] = await Promise.all([requireUser(), loadExam(params), getAttempt(attemptId)]);
  if (!attempt || attempt.prompt.userExamId !== myExam.id) notFound();
  const prompt = attempt.prompt;
  const base = `/concursos/${myExam.id}/discursiva`;
  const withAi = aiAvailable();

  const header = (
    <div className="grid gap-1">
      <Link href={`${base}/${prompt.id}`} className="inline-flex min-h-10 items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> {prompt.title}
      </Link>
      <h2 className="text-2xl font-semibold">{attempt.submittedAt ? "Tentativa enviada" : "Escrevendo"}</h2>
      <p className="text-sm text-muted-foreground">
        Começou em {formatDateTime(attempt.startedAt, user.timezone)}
        {attempt.limitMinutes ? ` · limite de ${attempt.limitMinutes} min` : ""}
        {[prompt.minLines && ` · mínimo ${prompt.minLines} linhas`, prompt.maxLines && ` · máximo ${prompt.maxLines} linhas`, prompt.maxScore !== null && ` · nota máxima ${formatScore(prompt.maxScore)}`]
          .filter(Boolean)
          .join("")}
      </p>
    </div>
  );

  const discard = (
    <ConfirmAction
      action={deleteAttempt.bind(null, attempt.id)}
      trigger={
        <>
          <Trash2 aria-hidden /> {attempt.submittedAt ? "Excluir tentativa" : "Descartar tentativa"}
        </>
      }
      title={attempt.submittedAt ? "Excluir esta tentativa?" : "Descartar esta tentativa?"}
      description="O texto e a correção desta tentativa serão apagados. Não dá para desfazer."
      confirm={attempt.submittedAt ? "Excluir" : "Descartar"}
      pending="Apagando…"
    />
  );

  if (!attempt.submittedAt) {
    return (
      <div className="grid gap-6">
        {header}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
          <aside className="grid gap-3 lg:sticky lg:top-4">
            <ThemePanel prompt={prompt} open />
            {prompt.rubric && <RubricPanel rubric={prompt.rubric} />}
            <div>{discard}</div>
          </aside>
          <div className="w-full max-w-reading">
            <EssayWriter
              attemptId={attempt.id}
              initialText={attempt.text}
              updatedAt={attempt.updatedAt}
              startedAt={attempt.startedAt}
              limitMinutes={attempt.limitMinutes}
              minLines={prompt.minLines}
              maxLines={prompt.maxLines}
              save={saveAttemptText}
              submit={submitAttempt}
            />
          </div>
        </div>
      </div>
    );
  }

  const words = countWords(attempt.text);
  const lines = estimateLines(attempt.text);
  const status = lineStatus(lines, prompt.minLines, prompt.maxLines);
  const correction = attempt.correction;

  return (
    <div className="grid gap-8">
      {header}
      <p className="-mt-6 text-sm text-muted-foreground">
        Enviada em {formatDateTime(attempt.submittedAt, user.timezone)} · {formatMinutes(elapsedSeconds(attempt.startedAt, attempt.submittedAt))} ·{" "}
        {words} palavras · ~{lines} linhas
        {status === "short" && <span className="ml-1 rounded-sm bg-highlight/70 px-1 text-highlight-foreground">abaixo do mínimo</span>}
        {status === "long" && <span className="ml-1 rounded-sm bg-highlight/70 px-1 text-highlight-foreground">acima do máximo</span>}
      </p>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section aria-labelledby="text-title" className="grid max-w-reading gap-3">
          <h3 id="text-title" className="font-semibold">
            Seu texto
          </h3>
          <MarkedText text={attempt.text} quotes={correction?.melhorar.map((m) => m.trecho)} />
        </section>

        <aside className="grid gap-4 lg:sticky lg:top-4">
          <ThemePanel prompt={prompt} open={false} />
          {prompt.rubric ? (
            <section aria-labelledby="check-title" className="grid gap-2">
              <h3 id="check-title" className="font-semibold">
                Confira pelo espelho
              </h3>
              <SelfCheck attemptId={attempt.id} rubric={prompt.rubric} />
            </section>
          ) : (
            <p className="text-sm text-muted-foreground">
              Este tema não tem espelho para conferir.{" "}
              <Link href={`${base}/${prompt.id}/editar`} className="text-primary underline-offset-4 hover:underline">
                Escrever o espelho
              </Link>
            </p>
          )}
          {withAi ? (
            !correction && (
              <section aria-label="Correção com IA" className="grid gap-2 rounded-xl border bg-card p-4">
                <p className="text-sm text-muted-foreground">
                  A IA corrige como a banca: nota por critério{prompt.rubric ? " do espelho" : " (ela cria os critérios, já que o tema não tem espelho)"}, trechos a
                  melhorar e um resumo. A nota é uma estimativa.
                </p>
                <CorrectButton action={correctWithAi.bind(null, attempt.id)} again={false} />
              </section>
            )
          ) : (
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />A correção e a versão reescrita com IA aparecem quando a IA estiver disponível. Enquanto isso, confira
              pelo espelho.
            </p>
          )}
        </aside>
      </div>

      {correction && (
        <div className="grid gap-3">
          <CorrectionView correction={correction} text={attempt.text} correctedAt={attempt.correctedAt} timezone={user.timezone} />
          {withAi && <CorrectButton action={correctWithAi.bind(null, attempt.id)} again />}
        </div>
      )}

      <section aria-labelledby="rewrite-title" className="grid gap-3">
        <h3 id="rewrite-title" className="font-semibold">
          Versão reescrita
        </h3>
        {attempt.rewrite ? (
          <details className="rounded-xl border bg-card">
            <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium">Ver versão reescrita pela IA</summary>
            <div className="max-w-reading border-t px-4 py-3 text-[1.05rem] leading-8 whitespace-pre-wrap">{attempt.rewrite}</div>
          </details>
        ) : withAi ? (
          <>
            <p className="text-sm text-muted-foreground">
              Sob pedido: a IA reescreve o seu texto mantendo as suas ideias{correction ? " e aplicando a correção" : ""}, dentro do limite de linhas.
            </p>
            <RewriteButton action={rewriteWithAi.bind(null, attempt.id)} />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Disponível quando a IA estiver ligada.</p>
        )}
      </section>

      <div>{discard}</div>
    </div>
  );
}
