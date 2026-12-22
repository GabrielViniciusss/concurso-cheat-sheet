import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FilePen, Info, PenLine, Plus } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { ThemeGenerator } from "@/components/essays/theme-generator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { aiAvailable } from "@/lib/ai";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { formatScore, scoreLabel } from "@/lib/essays/model";
import { listAttempts, listPrompts } from "@/lib/essays/queries";
import { loadExam } from "../exam-header";
import { generateThemeAction, saveAiTheme } from "./actions";

export const metadata: Metadata = { title: "Discursiva" };
// "Gerar tema com IA" waits for the AI (budget 120 s).
export const maxDuration = 300;

export default function EssaysPage({ params }: PageProps<"/concursos/[id]/discursiva">) {
  return (
    <Suspense fallback={<EssaysSkeleton />}>
      <Essays params={params} />
    </Suspense>
  );
}

function EssaysSkeleton() {
  return (
    <div className="grid gap-6" aria-label="Carregando">
      <Skeleton className="h-16 w-full max-w-lg" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-3">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}

async function Essays({ params }: { params: Promise<{ id: string }> }) {
  const [user, myExam] = await Promise.all([requireUser(), loadExam(params)]);
  const [prompts, attempts] = await Promise.all([listPrompts(myExam.id), listAttempts(myExam.id, 20)]);
  const withAi = aiAvailable();
  const base = `/concursos/${myExam.id}/discursiva`;
  const d = myExam.role.rules.discursive;
  const format = d
    ? [d.lines && `até ${d.lines} linhas`, d.maxScore !== null && `nota máxima ${formatScore(d.maxScore)}`, d.minScore !== null && `mínimo ${formatScore(d.minScore)}`].filter(Boolean).join(" · ")
    : null;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h2 className="text-2xl font-semibold">Discursiva</h2>
          <p className="text-muted-foreground">
            {format ? `Formato do edital: ${format}.` : "O edital deste concurso não tem o formato da discursiva cadastrado. "}
            {!format && (
              <Link href={`/concursos/${myExam.id}/edital`} className="text-primary underline-offset-4 hover:underline">
                Cadastrar nas regras
              </Link>
            )}
          </p>
        </div>
        <Button asChild>
          <Link href={`${base}/novo`}>
            <Plus aria-hidden /> Novo tema
          </Link>
        </Button>
      </div>

      {withAi ? (
        <ThemeGenerator generate={generateThemeAction.bind(null, myExam.id)} save={saveAiTheme.bind(null, myExam.id)} />
      ) : (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />A IA não está disponível agora: crie os temas na mão e confira o texto pelo espelho. Gerar tema e
          corrigir com IA aparecem quando ela voltar.
        </p>
      )}

      {prompts.length === 0 ? (
        <EmptyState
          icon={FilePen}
          title="Nenhum tema ainda"
          action={
            <Button asChild>
              <Link href={`${base}/novo`}>
                <Plus aria-hidden /> Criar o primeiro tema
              </Link>
            </Button>
          }
        >
          <ol className="list-decimal space-y-1 pl-5 text-left">
            <li>Crie um tema no formato do edital{withAi ? " ou peça um à IA" : ""}, com o espelho do que o corretor procura.</li>
            <li>Escreva com cronômetro, contagem de palavras e estimativa de linhas.</li>
            <li>Envie e confira o espelho{withAi ? " ou peça a correção com IA, com nota por critério" : ""}.</li>
          </ol>
        </EmptyState>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <section aria-labelledby="themes-title" className="grid gap-3">
            <h3 id="themes-title" className="font-semibold">
              Temas ({prompts.length})
            </h3>
            <ul className="grid gap-3">
              {prompts.map((p) => (
                <li key={p.id} className="grid gap-2 rounded-xl border bg-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <Link href={`${base}/${p.id}`} className="text-lg font-semibold underline-offset-4 hover:underline">
                      {p.title}
                    </Link>
                    <Badge variant="outline">{p.origin === "ai" ? "Criado com IA" : "Criado por você"}</Badge>
                  </div>
                  <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    <span>
                      {p.attempts === 0 ? "Nenhuma tentativa" : `${p.attempts} ${p.attempts === 1 ? "tentativa" : "tentativas"}`}
                      {p.attempts > p.submitted ? ` (${p.attempts - p.submitted} em andamento)` : ""}
                    </span>
                    {p.best && <span>Melhor nota: {scoreLabel(p.best.total, p.best.max)}</span>}
                    {!p.rubric && <span>Sem espelho</span>}
                  </p>
                  {p.draftId && (
                    <Button asChild variant="outline" className="justify-self-start">
                      <Link href={`${base}/tentativa/${p.draftId}`}>
                        <PenLine aria-hidden /> Continuar escrevendo
                      </Link>
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="history-title" className="grid gap-3">
            <h3 id="history-title" className="font-semibold">
              Histórico
            </h3>
            {attempts.length === 0 ? (
              <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Suas tentativas aparecem aqui, com a nota de cada uma.</p>
            ) : (
              <ul className="divide-y rounded-xl border bg-card">
                {attempts.map((a) => (
                  <li key={a.id}>
                    <Link href={`${base}/tentativa/${a.id}`} className="grid min-h-12 gap-0.5 px-4 py-3 hover:bg-muted">
                      <span className="line-clamp-1 font-medium">{a.promptTitle}</span>
                      <span className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
                        <span>{formatDateTime(a.startedAt, user.timezone)}</span>
                        <span className="tabular-nums">
                          {a.correction ? scoreLabel(a.correction.total, a.correction.max) : a.submittedAt ? "Enviada, sem correção" : "Rascunho"}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
