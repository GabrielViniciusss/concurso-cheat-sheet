import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BookOpen, ChartNoAxesColumn, CircleAlert, ClipboardList, ListChecks, MessageCircle, NotebookPen, Target } from "lucide-react";
import { aiAvailable } from "@/lib/ai";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { points } from "@/lib/mocks/model";
import { adjustMessage, MIN_SAMPLE, percent, weakLabel, type WeakPoint } from "@/lib/performance/model";
import { MAX_ANSWERS } from "@/lib/performance/queries";
import { performanceReport, type PerformanceReport } from "@/lib/performance/report";
import { RateBar, WeeklyCharts } from "@/components/performance/charts";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { loadExam } from "../exam-header";

export const metadata: Metadata = { title: "Desempenho" };

export default function PerformancePage({ params }: PageProps<"/concursos/[id]/desempenho">) {
  return (
    <Suspense fallback={<PerformanceSkeleton />}>
      <Performance params={params} />
    </Suspense>
  );
}

function PerformanceSkeleton() {
  return (
    <div className="grid gap-6" aria-label="Carregando">
      <Skeleton className="h-8 w-48" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    </div>
  );
}

function Section({ id, title, icon: Icon, children, className }: { id: string; title: string; icon: typeof Target; children: React.ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={`grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 rounded-xl border bg-card p-4 sm:p-5 ${className ?? ""}`}>
      <h3 id={id} className="flex items-center gap-2 font-sans text-lg font-semibold">
        <Icon className="size-4.5 text-primary" aria-hidden /> {title}
      </h3>
      {children}
    </section>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="grid gap-0.5 rounded-xl border bg-card p-3 sm:p-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      <strong className="text-2xl font-semibold tabular-nums">{value}</strong>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}

async function Performance({ params }: { params: Promise<{ id: string }> }) {
  const [user, myExam] = await Promise.all([requireUser(), loadExam(params)]);
  const report = await performanceReport(myExam, user);
  const base = `/concursos/${myExam.id}`;
  const { total } = report.subjects;
  const cov = report.coverage;

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h2 className="text-2xl font-semibold">Desempenho</h2>
        <p className="max-w-prose text-muted-foreground">
          Conta só a <strong>primeira vez</strong> que você respondeu cada questão, nos últimos 12 meses: refazer depois de ver o
          gabarito não infla a porcentagem (os erros refeitos ficam no caderno de erros). Questões anuladas ficam de fora.
        </p>
        {report.capped && (
          <p className="text-sm text-muted-foreground">Mostrando as {MAX_ANSWERS.toLocaleString("pt-BR")} respostas mais recentes.</p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Questões respondidas" value={total.answered.toLocaleString("pt-BR")} hint="primeira tentativa, 12 meses" />
        <Tile label="Acerto geral" value={percent(total.rate)} hint={total.answered > 0 && total.small ? "poucas questões" : undefined} />
        <Tile label="Erros pendentes" value={report.pendingErrors.toLocaleString("pt-BR")} hint="no caderno de erros, todas as matérias" />
        <Tile label="Edital com material" value={percent(cov.material.share)} hint={cov.total ? `${cov.material.count} de ${cov.total} tópicos` : "sem tópicos no edital"} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Subjects report={report} base={base} />
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
          <WeakPoints weak={report.weak} base={base} hasAnswers={total.answered > 0} />
          <Section id="evolucao" title="Evolução" icon={ChartNoAxesColumn}>
            {total.answered === 0 ? (
              <p className="text-sm text-muted-foreground">O gráfico aparece quando você responder questões.</p>
            ) : (
              <WeeklyCharts weeks={report.weeks} />
            )}
          </Section>
        </div>
      </div>

      <Mocks report={report} base={base} timezone={user.timezone} />
      <Coverage report={report} base={base} />
    </div>
  );
}

function Subjects({ report, base }: { report: PerformanceReport; base: string }) {
  const { subjects, other, total } = report.subjects;
  return (
    <Section id="por-materia" title="Acertos por matéria" icon={Target}>
      {total.answered === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="Nenhuma questão respondida ainda"
          action={
            <Button asChild>
              <Link href={`${base}/questoes`}>Resolver questões</Link>
            </Button>
          }
        >
          Responda questões do banco nas matérias deste concurso e o acerto por matéria e por assunto aparece aqui.
        </EmptyState>
      ) : (
        <>
          {subjects.length === 0 && (
            <p className="text-sm text-muted-foreground">
              O edital deste concurso ainda não tem matérias cadastradas: tudo aparece em “outras matérias”.{" "}
              <Link href={`${base}/edital`} className="text-primary underline underline-offset-3">
                Cadastrar o edital
              </Link>
            </p>
          )}
          <ul className="grid gap-4">
            {subjects.map((subject) => (
              <li key={subject.id} className="grid gap-2">
                <RateBar stat={subject} label={subject.name} />
                {subject.topics.length > 0 && (
                  <details className="group">
                    <summary className="flex min-h-10 cursor-pointer items-center text-sm text-primary">
                      Por assunto ({subject.topics.length})
                    </summary>
                    <ul className="mt-1 grid gap-3 border-l-2 pl-3">
                      {subject.topics.map((topic) => (
                        <li key={topic.id ?? "none"}>
                          <RateBar stat={topic} label={topic.name} />
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            ))}
            {other.answered > 0 && (
              <li className="grid gap-1 border-t pt-4">
                <RateBar stat={other} label="Outras matérias" />
                <p className="text-xs text-muted-foreground">Fora do edital deste concurso: {other.names.slice(0, 6).join(", ")}{other.names.length > 6 ? "…" : ""}.</p>
              </li>
            )}
          </ul>
          <p className="text-xs text-muted-foreground">“Poucas questões”: menos de {MIN_SAMPLE} respondidas; a porcentagem ainda muda muito.</p>
        </>
      )}
    </Section>
  );
}

function practiceHref(base: string, point: WeakPoint) {
  return `${base}/questoes?materia=${point.subjectId}${point.topicId ? `&assunto=${point.topicId}` : ""}`;
}

function WeakPoints({ weak, base, hasAnswers }: { weak: WeakPoint[]; base: string; hasAnswers: boolean }) {
  const withAi = aiAvailable();
  return (
    <Section id="pontos-fracos" title="Pontos fracos" icon={CircleAlert}>
      {weak.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {hasAnswers
            ? `Nenhum ponto fraco claro: é preciso ao menos ${MIN_SAMPLE} questões num assunto ou matéria com acerto abaixo de 70%, ou vários erros pendentes.`
            : "Os pontos fracos aparecem quando houver questões respondidas suficientes."}
        </p>
      ) : (
        <>
          <ol className="grid gap-3">
            {weak.map((point) => (
              <li key={`${point.subjectId}-${point.topicId}`} className="grid gap-2 rounded-lg border bg-background p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-medium">{weakLabel(point)}</span>
                  <span className="text-sm tabular-nums">
                    {point.rate !== null ? (
                      <>
                        <strong>{percent(point.rate)}</strong> <span className="text-muted-foreground">em {point.answered}</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">{point.answered} respondidas</span>
                    )}
                  </span>
                </div>
                {point.pending > 0 && (
                  <p className="text-sm text-muted-foreground">
                    {point.pending} {point.pending === 1 ? "erro pendente" : "erros pendentes"} nesta matéria
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" className="min-h-10" asChild>
                    <Link href={practiceHref(base, point)}>
                      <ListChecks aria-hidden /> Praticar
                    </Link>
                  </Button>
                  {point.pending > 0 && (
                    <Button size="sm" variant="ghost" className="min-h-10" asChild>
                      <Link href={`/questoes/erros?materia=${point.subjectId}`}>
                        <NotebookPen aria-hidden /> Caderno de erros
                      </Link>
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {withAi ? (
            <div className="grid gap-1.5">
              <Button asChild className="justify-self-start">
                <Link href={`${base}/chat?mensagem=${encodeURIComponent(adjustMessage(weak))}`}>
                  <MessageCircle aria-hidden /> Propor ajuste no cronograma
                </Link>
              </Button>
              <p className="text-xs text-muted-foreground">Abre o chat com a mensagem pronta; você revisa e envia. Nada muda sem você aceitar a proposta.</p>
            </div>
          ) : (
            <div className="grid gap-1.5">
              <Button disabled className="justify-self-start">
                <MessageCircle aria-hidden /> Propor ajuste no cronograma
              </Button>
              <p className="text-xs text-muted-foreground">
                A IA não está configurada neste site.{" "}
                <Link href={`${base}/cronograma`} className="text-primary underline underline-offset-3">
                  Ajuste o cronograma na mão
                </Link>
                .
              </p>
            </div>
          )}
        </>
      )}
    </Section>
  );
}

function Mocks({ report, base, timezone }: { report: PerformanceReport; base: string; timezone: string }) {
  const mocks = report.mocks.slice(0, 10);
  return (
    <Section id="simulados" title="Simulados e mínimos" icon={ClipboardList}>
      {mocks.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhum simulado terminado.{" "}
          <Link href={`${base}/simulados/novo`} className="text-primary underline underline-offset-3">
            Fazer um simulado
          </Link>{" "}
          para comparar sua nota com os mínimos do edital.
        </p>
      ) : (
        <ol className="grid gap-3 md:grid-cols-2">
          {mocks.map((mock) => {
            const score = mock.score!;
            return (
              <li key={mock.id} className="grid gap-2 rounded-lg border bg-background p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={`${base}/simulados/${mock.id}`} className="min-w-0 font-medium text-primary hover:underline">
                    {mock.title}
                  </Link>
                  <span className="text-xs text-muted-foreground">{formatDateTime(mock.finished_at!, timezone)}</span>
                </div>
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="tabular-nums">
                    <strong>{points(score.score)}</strong> / {points(score.max)}
                    {score.minTotal !== null && <span className="text-muted-foreground"> · mínimo {points(score.minTotal)}</span>}
                  </span>
                  {score.passed === true && <Badge className="bg-success text-success-foreground">Atingiu os mínimos</Badge>}
                  {score.passed === false && <Badge variant="destructive">Abaixo do mínimo</Badge>}
                  {score.passed === null && <Badge variant="outline">Sem mínimo no edital</Badge>}
                </p>
                {score.blocks.length > 1 && (
                  <table className="w-full text-sm tabular-nums">
                    <caption className="sr-only">Nota por bloco de {mock.title}</caption>
                    <thead className="text-muted-foreground">
                      <tr>
                        <th scope="col" className="text-left font-medium">
                          Bloco
                        </th>
                        <th scope="col" className="text-right font-medium">
                          Nota
                        </th>
                        <th scope="col" className="text-right font-medium">
                          Mínimo
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {score.blocks.map((block) => (
                        <tr key={block.name} className="border-t">
                          <th scope="row" className="py-1 text-left font-normal">
                            {block.name}
                          </th>
                          <td className="py-1 text-right">
                            {points(block.score)} / {points(block.max)}
                          </td>
                          <td className={`py-1 text-right ${block.passed === false ? "font-semibold text-destructive" : ""}`}>
                            {block.minScore === null ? "—" : points(block.minScore)}
                            {block.passed === false && <span className="sr-only"> (abaixo)</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}

function CoverageStat({ label, count, total, share }: { label: string; count: number; total: number; share: number | null }) {
  return <RateBar stat={{ answered: total, correct: count, rate: share, small: false }} label={label} />;
}

function Coverage({ report, base }: { report: PerformanceReport; base: string }) {
  const cov = report.coverage;
  const shown = cov.uncovered.slice(0, 40);
  return (
    <Section id="cobertura" title="Cobertura do edital" icon={BookOpen}>
      {cov.total === 0 ? (
        <p className="text-sm text-muted-foreground">
          O edital ainda não tem tópicos.{" "}
          <Link href={`${base}/edital`} className="text-primary underline underline-offset-3">
            Cadastrar o conteúdo do edital
          </Link>
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="grid content-start gap-4">
            <CoverageStat label="Com material ligado" count={cov.material.count} total={cov.total} share={cov.material.share} />
            <CoverageStat label="Com bloco do cronograma concluído" count={cov.blocks.count} total={cov.total} share={cov.blocks.share} />
            <CoverageStat label="Com questões respondidas" count={cov.questions.count} total={cov.questions.linkable} share={cov.questions.share} />
            {cov.questions.linkable < cov.total && (
              <p className="text-xs text-muted-foreground">
                Questões só contam para tópicos ligados a um assunto do banco ({cov.questions.linkable} de {cov.total}). A ligação
                é feita no edital do concurso.
              </p>
            )}
          </div>
          <div className="grid content-start gap-2">
            <h4 className="text-sm font-medium">
              {cov.uncovered.length === 0 ? "Todos os tópicos têm algo estudado." : `Tópicos sem nada ainda (${cov.uncovered.length})`}
            </h4>
            {shown.length > 0 && (
              <ul className="grid max-h-80 gap-1 overflow-auto rounded-lg border bg-background p-2 text-sm">
                {shown.map((topic) => (
                  <li key={topic.id} className="grid px-1 py-0.5">
                    <span className="text-xs text-muted-foreground">{topic.discipline}</span>
                    <span>{topic.text}</span>
                  </li>
                ))}
                {cov.uncovered.length > shown.length && <li className="px-1 text-muted-foreground">e mais {cov.uncovered.length - shown.length}…</li>}
              </ul>
            )}
            {cov.uncovered.length > 0 && (
              <Link href={`${base}/materiais`} className="inline-flex min-h-10 items-center text-sm text-primary hover:underline">
                Ligar materiais aos tópicos
              </Link>
            )}
          </div>
        </div>
      )}
    </Section>
  );
}
