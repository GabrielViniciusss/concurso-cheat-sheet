import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CircleCheck, ExternalLink, EyeOff, ListChecks, Trash2, Upload } from "lucide-react";
import { ConfirmAction } from "@/components/confirm-action";
import { SubmitButton } from "@/components/forms";
import { MarkdownView } from "@/components/materials/markdown-view";
import { PriorMockSection } from "@/components/mocks/prior-mock-section";
import { AiClassifyPanel } from "@/components/questions/ai-classify-panel";
import { ClassifyForm, CLASSIFY_FORM } from "@/components/questions/classify-form";
import { EditQuestionForm } from "@/components/questions/edit-question-form";
import { QuestionText } from "@/components/questions/question-body";
import { ListSkeleton } from "@/components/questions/skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { setHidden } from "@/app/(app)/questoes/actions";
import { aiAvailable } from "@/lib/ai";
import { requireUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/exams/queries";
import { AI_DIVERGENCE_FLAG, AI_DIVERGENCE_LABEL, CLASSIFY_CHUNK } from "@/lib/questions/ai-classify";
import { latestClassification } from "@/lib/questions/ai-classify-job";
import { DIFFICULTY_LABELS, FLAG_LABELS, FORMAT_LABELS, answerLabel, sourceLine, unescapeMarkdown } from "@/lib/questions/model";
import { bookletUrl, examQuestionIds, getPriorExam, getQuestions, listSubjects, type PriorExam, type Question } from "@/lib/questions/queries";
import { answerKeySections, chooseAnswerKeySection, discardExam, markChecked, publishExam, saveContext } from "../actions";
import { saveExplanation } from "./explanation-actions";

export const metadata: Metadata = { title: "Prova anterior" };

// "Está certa" clears all of these, the AI's disagreement with the answer key included.
const DOUBTS = ["options", "short", "figure", AI_DIVERGENCE_FLAG];
const DOUBT_LABELS: Record<string, string> = { ...FLAG_LABELS, [AI_DIVERGENCE_FLAG]: AI_DIVERGENCE_LABEL };
const VIEWS = {
  todas: "Todas",
  conferir: "Para conferir",
  "sem-gabarito": "Sem gabarito",
  "sem-materia": "Sem matéria",
} as const;
type View = keyof typeof VIEWS;

function inView(q: Question, view: View) {
  if (view === "conferir") return q.flags.some((f) => DOUBTS.includes(f));
  if (view === "sem-gabarito") return q.flags.includes("answer");
  if (view === "sem-materia") return !q.subject;
  return true;
}

export default function PriorExamPage({ params, searchParams }: PageProps<"/questoes/provas/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <PriorExamContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PriorExamContent({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, { id }, query] = await Promise.all([requireUser(), params, searchParams]);
  if (!isUuid(id)) notFound();
  const exam = await getPriorExam(id);
  if (!exam) notFound();
  const checking = exam.canEdit && exam.status === "review";

  return (
    <div className="grid gap-6">
      <header className="grid gap-2">
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{FORMAT_LABELS[exam.format]}</span>
          <span aria-hidden>·</span>
          <span>
            {exam.questionCount} {exam.questionCount === 1 ? "questão" : "questões"}
          </span>
          {exam.status === "review" ? <Badge variant="outline">Em conferência</Badge> : <Badge variant="secondary">No banco</Badge>}
          {exam.hidden && <Badge variant="destructive">Oculta</Badge>}
        </p>
        <h1 className="text-3xl font-semibold md:text-4xl">{sourceLine({ banca: exam.banca?.name, year: exam.year })}</h1>
        <p className="text-lg">
          {exam.organization} · {exam.role}
        </p>
        {exam.officialUrl && (
          <a href={exam.officialUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-10 items-center gap-1.5 text-primary hover:underline">
            Página oficial da prova <ExternalLink className="size-4" aria-hidden />
          </a>
        )}
      </header>

      {checking ? (
        <Checking exam={exam} view={(Object.keys(VIEWS).includes(String(query.ver)) ? query.ver : "todas") as View} />
      ) : (
        <Overview exam={exam} isAdmin={user.isAdmin} />
      )}
    </div>
  );
}

function Overview({ exam, isAdmin }: { exam: PriorExam; isAdmin: boolean }) {
  return (
    <div className="grid gap-6">
      {exam.status === "published" ? (
        <>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href={`/questoes?prova=${exam.id}`}>
                <ListChecks aria-hidden /> Resolver as questões desta prova
              </Link>
            </Button>
          </div>
          {!exam.hidden && (
            <Suspense fallback={null}>
              <PriorMockSection exam={exam} />
            </Suspense>
          )}
        </>
      ) : (
        <p className="rounded-xl border bg-card p-4 text-muted-foreground">
          Esta prova está sendo conferida por quem a enviou. As questões entram no banco quando a conferência terminar.
        </p>
      )}
      {isAdmin && (
        <section aria-labelledby="admin-title" className="grid gap-3 rounded-xl border border-dashed p-4">
          <h2 id="admin-title" className="font-semibold">
            Administração
          </h2>
          <p className="text-sm text-muted-foreground">Ocultar tira do banco sem apagar o histórico de respostas de ninguém.</p>
          <div className="flex flex-wrap gap-2">
            <form action={setHidden.bind(null, "exam", exam.id, !exam.hidden)}>
              <SubmitButton variant="outline" pendingText="Salvando…">
                <EyeOff aria-hidden /> {exam.hidden ? "Mostrar esta prova" : "Ocultar esta prova"}
              </SubmitButton>
            </form>
            {exam.banca && (
              <form action={setHidden.bind(null, "banca", exam.banca.id, true)}>
                <SubmitButton variant="outline" pendingText="Salvando…">
                  <EyeOff aria-hidden /> Ocultar todas as originais da {exam.banca.name}
                </SubmitButton>
              </form>
            )}
            {exam.banca && (
              <form action={setHidden.bind(null, "banca", exam.banca.id, false)}>
                <SubmitButton variant="ghost" pendingText="Salvando…">
                  Mostrar as originais da {exam.banca.name}
                </SubmitButton>
              </form>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

async function Checking({ exam, view }: { exam: PriorExam; view: View }) {
  const ids = await examQuestionIds(exam.id);
  const withAi = aiAvailable();
  const [questions, url, subjects, classification] = await Promise.all([
    getQuestions(ids),
    bookletUrl(exam.bookletPath),
    listSubjects(),
    withAi ? latestClassification(exam.id, ids) : null,
  ]);
  const counts = Object.fromEntries((Object.keys(VIEWS) as View[]).map((v) => [v, questions.filter((q) => inView(q, v)).length])) as Record<View, number>;
  const missing = counts["sem-gabarito"];
  const seenContexts = new Set<string>();

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="grid gap-4">
        <p className="rounded-xl border bg-highlight/30 p-4 text-[0.95rem]">
          Confira principalmente as questões marcadas <strong>para conferir</strong>: alternativas que não fecharam, enunciado
          curto demais ou figura e formatação que o texto não carrega (para essas, o recorte da página aparece junto).
        </p>
        <nav aria-label="Mostrar" className="flex flex-wrap gap-2">
          {(Object.keys(VIEWS) as View[]).map((v) => (
            <Link
              key={v}
              href={v === "todas" ? `/questoes/provas/${exam.id}` : `/questoes/provas/${exam.id}?ver=${v}`}
              aria-current={view === v ? "page" : undefined}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-medium hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
            >
              {VIEWS[v]} <span className="tabular-nums opacity-80">{counts[v]}</span>
            </Link>
          ))}
        </nav>

        {counts[view] === 0 && <p className="rounded-xl border bg-card p-6 text-center text-muted-foreground">Nenhuma questão aqui.</p>}

        <ol className="grid gap-4">
          {questions.map((q) => {
            const showContextEditor = q.context && !seenContexts.has(q.context.id);
            if (q.context) seenContexts.add(q.context.id);
            const doubts = q.flags.filter((f) => DOUBTS.includes(f));
            return (
              <li key={q.id} hidden={!inView(q, view)}>
                <article className="grid gap-4 rounded-xl border bg-card p-4 sm:p-6" aria-labelledby={`q-${q.id}`}>
                  <header className="flex flex-wrap items-start gap-3">
                    <input
                      type="checkbox"
                      name="ids"
                      value={q.id}
                      form={CLASSIFY_FORM}
                      data-classified={q.subject ? "1" : "0"}
                      aria-label={`Selecionar a questão ${q.number}`}
                      className="mt-1 size-5 accent-primary"
                    />
                    <div className="grid min-w-0 flex-1 gap-2">
                      <h2 id={`q-${q.id}`} className="font-semibold">
                        Questão {q.number}
                      </h2>
                      <div className="flex flex-wrap gap-1.5">
                        {q.status === "annulled" ? (
                          <Badge variant="destructive">Anulada</Badge>
                        ) : q.key?.answer ? (
                          <Badge variant="secondary">Gabarito: {answerLabel(q.format, q.key.answer)}</Badge>
                        ) : (
                          <Badge variant="destructive">Sem gabarito</Badge>
                        )}
                        {q.subject ? <Badge variant="outline">{q.subject.name}</Badge> : <Badge variant="outline">Sem matéria</Badge>}
                        {q.topic && <Badge variant="outline">{q.topic.name}</Badge>}
                        {q.difficulty && <Badge variant="outline">{DIFFICULTY_LABELS[q.difficulty]}</Badge>}
                        {doubts.map((f) => (
                          <Badge key={f} className="bg-highlight text-highlight-foreground">
                            {DOUBT_LABELS[f]}
                            {f === AI_DIVERGENCE_FLAG && classification?.divergent[q.id] && ` (IA: ${answerLabel(q.format, classification.divergent[q.id])})`}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </header>

                  <QuestionText question={q} bookletUrl={url} openContext={false} />
                  {showContextEditor && q.context && (
                    <details className="rounded-lg border p-3">
                      <summary className="cursor-pointer text-sm font-medium">Corrigir o texto-base</summary>
                      <form action={saveContext.bind(null, q.context.id, exam.id)} className="mt-3 grid gap-3">
                        <label htmlFor={`ctx-${q.context.id}`} className="sr-only">
                          Texto-base
                        </label>
                        <textarea
                          id={`ctx-${q.context.id}`}
                          name="text"
                          rows={8}
                          defaultValue={unescapeMarkdown(q.context.text)}
                          className="w-full rounded-lg border bg-background p-3 text-base"
                        />
                        <SubmitButton variant="outline" size="sm" pendingText="Salvando…">
                          Salvar texto-base
                        </SubmitButton>
                      </form>
                    </details>
                  )}
                  {q.options.length > 0 && q.format === "multiple_choice" && (
                    <ol className="grid gap-2">
                      {q.options.map((o) => (
                        <li key={o.letter} className="flex gap-3 rounded-lg border px-3 py-2">
                          <span className="font-semibold">{o.letter}</span>
                          <MarkdownView content={o.text} className="[&>p:last-child]:mb-0" />
                        </li>
                      ))}
                    </ol>
                  )}

                  {q.key?.explanation && (
                    <details className="rounded-lg border p-3">
                      <summary className="inline-flex min-h-10 cursor-pointer items-center text-sm font-medium">Explicação</summary>
                      <MarkdownView content={q.key.explanation} className="mt-2 text-[0.95rem]" />
                      <form action={saveExplanation.bind(null, q.id, exam.id)} className="mt-3 grid gap-3 border-t pt-3">
                        <label htmlFor={`exp-${q.id}`} className="text-sm font-medium">
                          Corrigir a explicação (em branco apaga)
                        </label>
                        <textarea
                          id={`exp-${q.id}`}
                          name="explanation"
                          rows={6}
                          maxLength={20000}
                          defaultValue={q.key.explanation}
                          className="w-full rounded-lg border bg-background p-3 text-base"
                        />
                        <SubmitButton variant="outline" size="sm" pendingText="Salvando…">
                          Salvar explicação
                        </SubmitButton>
                      </form>
                    </details>
                  )}

                  <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                    {doubts.length > 0 && (
                      <form action={markChecked.bind(null, q.id, exam.id)}>
                        <SubmitButton variant="outline" size="sm" pendingText="Salvando…">
                          <CircleCheck aria-hidden /> Está certa
                        </SubmitButton>
                      </form>
                    )}
                    <details className="w-full">
                      <summary className="inline-flex min-h-10 cursor-pointer items-center text-sm font-medium text-primary">Corrigir esta questão</summary>
                      <div className="mt-3">
                        <EditQuestionForm
                          questionId={q.id}
                          examId={exam.id}
                          format={q.format}
                          statement={q.statement}
                          options={q.options.map((o) => o.text)}
                          answer={q.key?.answer ?? null}
                          status={q.status}
                          statusNote={q.statusNote}
                        />
                      </div>
                    </details>
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      </div>

      <aside className="grid gap-4 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto lg:overscroll-contain lg:pb-1">
        <section aria-labelledby="publish-title" className="grid gap-3 rounded-xl border bg-card p-4">
          <h2 id="publish-title" className="font-semibold">
            Publicar no banco
          </h2>
          {missing > 0 ? (
            <p className="text-sm text-muted-foreground">
              Falta o gabarito de {missing} {missing === 1 ? "questão" : "questões"}. Informe a resposta ou marque como anulada para
              publicar.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Depois de publicada, a prova fica disponível para todos e não pode mais ser editada por você.</p>
          )}
          <form action={publishExam.bind(null, exam.id)}>
            <SubmitButton className="w-full" disabled={missing > 0} pendingText="Publicando…">
              <Upload aria-hidden /> Publicar {questions.length} {questions.length === 1 ? "questão" : "questões"}
            </SubmitButton>
          </form>
          <ConfirmAction
            action={discardExam.bind(null, exam.id)}
            className="w-full"
            trigger={
              <>
                <Trash2 aria-hidden /> Descartar esta prova
              </>
            }
            title="Descartar esta prova?"
            description="As questões extraídas e os arquivos enviados são apagados. Você pode enviar a prova de novo depois."
            confirm="Descartar"
            pending="Descartando…"
          />
        </section>

        {exam.answerKeyPath && (
          <Suspense fallback={null}>
            <AnswerKeyChoice exam={exam} />
          </Suspense>
        )}

        {withAi && <AiClassifyPanel examId={exam.id} total={questions.length} chunk={CLASSIFY_CHUNK} initial={classification?.summary ?? null} />}

        <ClassifyForm examId={exam.id} subjects={subjects.map((s) => s.name)} />
      </aside>
    </div>
  );
}

/** Answer keys with several provas (cargos, "tipos"): which part was used, and a way to change it. Reads the PDF again,
 * so it streams in after the list. */
async function AnswerKeyChoice({ exam }: { exam: PriorExam }) {
  const sections = await answerKeySections(exam.id);
  if (sections.length < 2) return null;
  return (
          <section aria-labelledby="key-title" className="grid gap-3 rounded-xl border bg-card p-4">
            <h2 id="key-title" className="font-semibold">
              Parte do gabarito
            </h2>
            <p className="text-sm text-muted-foreground">O arquivo tem o gabarito de {sections.length} provas. Confira se usamos a certa.</p>
            <form action={chooseAnswerKeySection.bind(null, exam.id)} className="grid gap-3">
              <label htmlFor="section" className="sr-only">
                Parte do gabarito
              </label>
              <NativeSelect id="section" name="section" defaultValue={String(Math.max(0, sections.findIndex((s) => s.title === exam.answerKeySection)))}>
                {sections.map((s, i) => (
                  <option key={i} value={i}>
                    {s.title || `Parte ${i + 1}`} ({s.count})
                  </option>
                ))}
              </NativeSelect>
              <SubmitButton variant="outline" pendingText="Aplicando…">
                Usar esta parte
              </SubmitButton>
            </form>
          </section>
  );
}
