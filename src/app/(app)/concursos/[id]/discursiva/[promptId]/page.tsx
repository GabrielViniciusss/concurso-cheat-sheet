import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, PenLine, Pencil, Trash2 } from "lucide-react";
import { ConfirmAction } from "@/components/confirm-action";
import { AttemptsTable } from "@/components/essays/attempts-table";
import { RubricList } from "@/components/essays/rubric-list";
import { StartAttempt } from "@/components/essays/start-attempt";
import { MarkdownView } from "@/components/materials/markdown-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { formatScore } from "@/lib/essays/model";
import { getPrompt } from "@/lib/essays/queries";
import { formatDuration } from "@/lib/exams/rules";
import { loadExam } from "../../exam-header";
import { deletePrompt, startAttempt } from "../actions";

export const metadata: Metadata = { title: "Tema de discursiva" };

export default function EssayPromptPage({ params }: PageProps<"/concursos/[id]/discursiva/[promptId]">) {
  return (
    <Suspense fallback={<PromptSkeleton />}>
      <PromptDetail params={params} />
    </Suspense>
  );
}

function PromptSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]" aria-label="Carregando">
      <Skeleton className="h-96 rounded-xl" />
      <Skeleton className="h-48 rounded-xl" />
    </div>
  );
}

async function PromptDetail({ params }: { params: Promise<{ id: string; promptId: string }> }) {
  const { promptId } = await params;
  const [user, myExam, prompt] = await Promise.all([requireUser(), loadExam(params), getPrompt(promptId)]);
  if (!prompt || prompt.userExamId !== myExam.id) notFound();
  const base = `/concursos/${myExam.id}/discursiva`;
  const draft = prompt.attempts.find((a) => !a.submittedAt);
  const limits = [
    prompt.minLines && `mínimo ${prompt.minLines} linhas`,
    prompt.maxLines && `máximo ${prompt.maxLines} linhas`,
    prompt.maxScore !== null && `nota máxima ${formatScore(prompt.maxScore)}`,
  ].filter(Boolean);
  const duration = myExam.role.rules.durationMinutes;

  return (
    <div className="grid gap-8">
      <div className="grid gap-1">
        <Link href={base} className="inline-flex min-h-10 items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Discursiva
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-2xl font-semibold">{prompt.title}</h2>
          <Badge variant="outline">{prompt.origin === "ai" ? "Criado com IA" : "Criado por você"}</Badge>
        </div>
        <p className="text-muted-foreground">{limits.length ? limits.join(" · ") : "Sem limites de linhas ou nota."}</p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="grid gap-6">
          <section aria-label="Tema" className="rounded-xl border bg-card p-4 md:p-6">
            <MarkdownView content={prompt.statement} className="max-w-reading" />
          </section>
          <section aria-labelledby="rubric-title" className="grid gap-3">
            <h3 id="rubric-title" className="font-semibold">
              Espelho de correção
            </h3>
            {prompt.rubric ? (
              <RubricList rubric={prompt.rubric} />
            ) : (
              <p className="text-sm text-muted-foreground">
                Este tema não tem espelho. Você pode{" "}
                <Link href={`${base}/${prompt.id}/editar`} className="text-primary underline-offset-4 hover:underline">
                  escrever um
                </Link>
                ; sem ele, a correção com IA cria os critérios no padrão da banca.
              </p>
            )}
          </section>
        </div>

        <aside className="grid gap-4 lg:sticky lg:top-4">
          <section aria-labelledby="start-title" className="grid gap-3 rounded-xl border bg-card p-4">
            <h3 id="start-title" className="font-semibold">
              Escrever
            </h3>
            {draft ? (
              <>
                <p className="text-sm text-muted-foreground">Você tem uma tentativa em andamento. O cronômetro continua de onde parou.</p>
                <Button asChild className="justify-self-start">
                  <Link href={`${base}/tentativa/${draft.id}`}>
                    <PenLine aria-hidden /> Continuar escrevendo
                  </Link>
                </Button>
              </>
            ) : (
              <StartAttempt
                action={startAttempt.bind(null, prompt.id)}
                hint={
                  duration
                    ? `A prova inteira dura ${formatDuration(duration)}; reserve para a discursiva o tempo que pretende usar no dia.`
                    : "Com limite, o cronômetro conta para trás e avisa no fim, sem apagar nada."
                }
              />
            )}
          </section>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href={`${base}/${prompt.id}/editar`}>
                <Pencil aria-hidden /> Editar tema
              </Link>
            </Button>
            <ConfirmAction
              action={deletePrompt.bind(null, prompt.id)}
              trigger={
                <>
                  <Trash2 aria-hidden /> Excluir
                </>
              }
              title="Excluir este tema?"
              description={
                prompt.attempts.length === 0
                  ? "O tema será apagado. Não dá para desfazer."
                  : `O tema e ${prompt.attempts.length === 1 ? "a tentativa feita nele serão apagados" : `as ${prompt.attempts.length} tentativas feitas nele serão apagados`}. Não dá para desfazer.`
              }
              confirm="Excluir tema"
              pending="Excluindo…"
            />
          </div>
        </aside>
      </div>

      <section aria-labelledby="attempts-title" className="grid gap-3">
        <h3 id="attempts-title" className="font-semibold">
          Tentativas
        </h3>
        {prompt.attempts.length === 0 ? (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            Nenhuma tentativa ainda. Cada vez que você escreve este tema, a tentativa fica aqui para comparar tempo, tamanho e notas.
          </p>
        ) : (
          <AttemptsTable attempts={prompt.attempts} rubric={prompt.rubric} basePath={base} timezone={user.timezone} />
        )}
      </section>
    </div>
  );
}
