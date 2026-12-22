"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { CircleCheck, FileText, LoaderCircle, RotateCcw, Sparkles } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { EditalJobState } from "@/lib/ai/tasks/edital-schemas";
import { ANSWER_FORMATS, formatDuration } from "@/lib/exams/rules";
import { ExamForm } from "../../../exam-form";
import { TopicsFields } from "../../../[id]/edital/topics-editor";
import { chooseRole, createFromReading, joinExistingExam } from "../actions";

type Props = { jobId: string; userId: string; initial: EditalJobState; editalUrl: string | null };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const isRunningPhase = (state: EditalJobState) => state.phase === "general" || state.phase === "role";

function PageLink({ page, url }: { page: number | null | undefined; url: string | null }) {
  if (!page) return null;
  return url ? (
    <a href={`${url}#page=${page}`} target="_blank" rel="noreferrer" className="text-sm text-muted-foreground underline underline-offset-2">
      p. {page}
    </a>
  ) : (
    <span className="text-sm text-muted-foreground">p. {page}</span>
  );
}

export function EditalReading({ jobId, userId, initial, editalUrl }: Props) {
  const [state, setState] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [pending, startTransition] = useTransition();
  const active = useRef(false);

  const run = useCallback(async () => {
    if (active.current) return;
    active.current = true;
    setRunning(true);
    setError(null);
    // The free AI tier is often busy for a minute or two: wait and retry a few times before asking.
    let busyRetries = 0;
    try {
      for (;;) {
        const res = await fetch(`/api/ai/edital/${jobId}`, { method: "POST" });
        const body = (await res.json().catch(() => ({ error: "A leitura não respondeu. Tente de novo." }))) as {
          state?: EditalJobState & { busy?: boolean };
          error?: string;
          code?: string;
        };
        if (res.status === 503 && body.code === "unavailable" && busyRetries < 3) {
          busyRetries++;
          setRetrying(true);
          await sleep(30_000);
          continue;
        }
        setRetrying(false);
        if (!res.ok || !body.state) {
          setError(body.error ?? "A leitura falhou. Tente de novo.");
          break;
        }
        setState(body.state);
        if (body.state.busy) {
          await sleep(5_000);
          continue;
        }
        if (!isRunningPhase(body.state)) break;
      }
    } catch {
      setError("Sem conexão com o site. Confira a internet e tente de novo.");
    } finally {
      active.current = false;
      setRunning(false);
      setRetrying(false);
    }
  }, [jobId]);

  // Picks the reading up where it stopped, also when the page comes back from the hidden Activity.
  useEffect(() => {
    if (!isRunningPhase(initial)) return;
    const timer = setTimeout(() => void run(), 0);
    return () => clearTimeout(timer);
  }, [initial, run]);

  const pick = (index: number) =>
    startTransition(async () => {
      const result = await chooseRole(jobId, index);
      if (result.error) {
        setError(result.error);
        return;
      }
      setState((current) => ({ ...current, roleIndex: index, role: undefined, phase: "role" }));
      void run();
    });

  const general = state.general;
  const role = general?.roles[state.roleIndex ?? -1];

  return (
    <div className="grid gap-6">
      <Steps state={state} running={running} retrying={retrying} />

      {error && (
        <Alert variant="destructive">
          <AlertTitle>{error}</AlertTitle>
          <AlertDescription>
            <Button variant="outline" className="mt-2" onClick={() => void run()} disabled={running}>
              <RotateCcw aria-hidden /> Tentar de novo
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {state.existingExamId && (
        <Alert>
          <AlertTitle>Este edital já é um concurso do catálogo</AlertTitle>
          <AlertDescription>
            <p>Você pode entrar nele em vez de criar outro: as datas, os cargos e o conteúdo já foram conferidos.</p>
            <Button
              className="mt-2"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await joinExistingExam(jobId);
                  if (result?.error) setError(result.error);
                })
              }
            >
              Entrar no concurso do catálogo
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {general && state.phase === "choose_role" && (
        <section aria-labelledby="roles-title" className="grid gap-3 rounded-xl border bg-card p-5">
          <h2 id="roles-title" className="font-heading text-lg font-semibold">
            Qual cargo você vai fazer?
          </h2>
          <p className="text-sm text-muted-foreground">
            A IA leu os dados gerais e achou {general.roles.length} {general.roles.length === 1 ? "cargo" : "cargos ou áreas"}. O
            conteúdo programático e as regras são lidos só para o cargo escolhido.
          </p>
          <ul className="grid gap-2">
            {general.roles.map((r, index) => (
              <li key={`${r.name}-${index}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                <div className="grid gap-0.5">
                  <p className="font-medium">{r.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {[r.vacancies && `Vagas: ${r.vacancies}`, r.salary && `Remuneração: ${r.salary}`].filter(Boolean).join(" · ") || "Vagas e remuneração não encontradas"}{" "}
                    <PageLink page={r.page} url={editalUrl} />
                  </p>
                </div>
                <Button variant={state.roleIndex === index ? "default" : "outline"} disabled={pending || running} onClick={() => pick(index)}>
                  Escolher
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {general && state.phase === "done" && (
        <>
          <Alert>
            <Sparkles aria-hidden />
            <AlertTitle>Confira antes de criar</AlertTitle>
            <AlertDescription>
              Cada campo mostra a página do edital de onde saiu; o que a IA não achou ficou em branco. A IA pode errar: corrija
              o que precisar.
            </AlertDescription>
          </Alert>
          {general.roles.length > 1 && (
            <Button variant="outline" className="justify-self-start" onClick={() => setState((s) => ({ ...s, phase: "choose_role" }))}>
              Escolher outro cargo
            </Button>
          )}
          <ExamForm
            action={createFromReading.bind(null, jobId)}
            userId={userId}
            submitLabel="Criar concurso"
            cancelHref="/concursos/novo"
            defaults={{
              title: general.title.value ?? "",
              organization: general.organization.value ?? "",
              banca: general.banca.value ?? "",
              registrationEnd: general.registrationEnd.value ?? "",
              examDate: general.examDate.value ?? "",
              roleName: role?.name ?? "",
              vacancies: role?.vacancies ?? "",
              salary: role?.salary ?? "",
            }}
            reading={{
              hidden: { jobId },
              editalUrl,
              pages: {
                title: general.title.page,
                organization: general.organization.page,
                banca: general.banca.page,
                registrationEnd: general.registrationEnd.page,
                examDate: general.examDate.page,
                roleName: role?.page,
                vacancies: role?.page,
                salary: role?.page,
              },
            }}
          >
            <ReadingDetails state={state} editalUrl={editalUrl} />
          </ExamForm>
        </>
      )}

      {general && state.phase === "done" && general.roles.length === 0 && (
        <p className="text-sm text-muted-foreground">A IA não achou cargos no edital. Preencha o cargo na mão.</p>
      )}
    </div>
  );
}

function Steps({ state, running, retrying }: { state: EditalJobState; running: boolean; retrying: boolean }) {
  const steps = [
    { key: "general", label: `Dados gerais e cargos (${state.pages} páginas)` },
    { key: "role", label: "Conteúdo programático e regras do cargo escolhido" },
  ];
  const doneGeneral = state.phase !== "general";
  const doneRole = state.phase === "done";
  return (
    <ol className="grid gap-2 rounded-xl border bg-card p-5" aria-live="polite">
      {steps.map((step) => {
        const done = step.key === "general" ? doneGeneral : doneRole;
        const current = state.phase === step.key;
        return (
          <li key={step.key} className="flex items-center gap-2">
            {done ? (
              <CircleCheck className="size-5 text-primary" aria-hidden />
            ) : current && running ? (
              <LoaderCircle className="size-5 animate-spin text-muted-foreground" aria-hidden />
            ) : (
              <FileText className="size-5 text-muted-foreground" aria-hidden />
            )}
            <span className={done ? "" : current ? "font-medium" : "text-muted-foreground"}>
              {step.label}
              {done ? " — pronto" : current && running ? " — lendo…" : ""}
            </span>
          </li>
        );
      })}
      {running && (
        <li className="text-sm text-muted-foreground">
          {retrying
            ? "A IA está ocupada agora. Tentando de novo em meio minuto…"
            : "Costuma levar de 1 a 4 minutos por etapa. Pode sair da página: ao voltar, a leitura continua de onde parou."}
        </li>
      )}
    </ol>
  );
}

function ReadingDetails({ state, editalUrl }: { state: EditalJobState; editalUrl: string | null }) {
  const general = state.general!;
  const content = state.role;
  const rules = content?.rules;
  return (
    <>
      <fieldset className="grid gap-4 rounded-xl border bg-card p-5 sm:p-6">
        <legend className="sr-only">Conteúdo programático</legend>
        <div aria-hidden>
          <p className="font-heading text-lg font-semibold">Conteúdo programático</p>
          <p className="text-sm text-muted-foreground">Matérias e tópicos do cargo, como o edital escreve.</p>
        </div>
        <TopicsFields
          groups={(content?.disciplines ?? []).map((d) => ({ discipline: d.name, topics: d.topics }))}
          pages={(content?.disciplines ?? []).map((d) => d.page)}
          editalUrl={editalUrl}
        />
      </fieldset>

      <section aria-labelledby="rules-title" className="grid gap-3 rounded-xl border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="rules-title" className="font-heading text-lg font-semibold">
            Regras da prova
          </h2>
          <PageLink page={rules?.page} url={editalUrl} />
        </div>
        {!rules || (rules.blocks.length === 0 && !rules.discursive) ? (
          <p className="text-sm text-muted-foreground">A IA não achou as regras da prova. Você pode preencher depois em Edital → Regras.</p>
        ) : (
          <>
            <ul className="grid gap-1 text-sm">
              {rules.blocks.map((block, i) => (
                <li key={i}>
                  <span className="font-medium">{block.name}</span>: {block.questions} questões ·{" "}
                  {ANSWER_FORMATS[block.format]} · peso {block.weight}
                  {block.penalty > 0 ? ` · um erro desconta ${block.penalty}` : ""}
                  {block.minScore !== null ? ` · mínimo ${block.minScore}` : ""}
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted-foreground">
              {[
                rules.minTotal !== null && `Mínimo total: ${rules.minTotal}`,
                rules.durationMinutes && `Duração: ${formatDuration(rules.durationMinutes)}`,
                rules.discursive &&
                  `Discursiva: ${[rules.discursive.lines && `${rules.discursive.lines} linhas`, rules.discursive.maxScore !== null && `nota até ${rules.discursive.maxScore}`, rules.discursive.minScore !== null && `mínimo ${rules.discursive.minScore}`].filter(Boolean).join(", ") || "sim"}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {rules.notes && <p className="text-sm">{rules.notes}</p>}
            <p className="text-sm text-muted-foreground">Entram como estão; ajuste depois em Edital → Regras.</p>
          </>
        )}
      </section>

      {(general.phases.length > 0 || general.locations.value) && (
        <section aria-labelledby="phases-title" className="grid gap-2 rounded-xl border bg-card p-5 sm:p-6">
          <h2 id="phases-title" className="font-heading text-lg font-semibold">
            Fases e locais
          </h2>
          {general.phases.length > 0 && (
            <ol className="list-decimal pl-5 text-sm">
              {general.phases.map((phase, i) => (
                <li key={i}>
                  {phase.name} <PageLink page={phase.page} url={editalUrl} />
                </li>
              ))}
            </ol>
          )}
          {general.locations.value && (
            <p className="text-sm">
              Locais: {general.locations.value} <PageLink page={general.locations.page} url={editalUrl} />
            </p>
          )}
          <p className="text-sm text-muted-foreground">Só para conferência: não são salvos.</p>
        </section>
      )}
    </>
  );
}
