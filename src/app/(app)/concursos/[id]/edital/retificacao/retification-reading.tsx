"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, FileText, LoaderCircle, RotateCcw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { extraRoles, roleKey, type EditalJobState } from "@/lib/ai/tasks/edital-schemas";

type Props = {
  jobId: string;
  initial: EditalJobState;
  roleName: string;
  choose: (roleIndex: number) => Promise<{ error?: string }>;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const isRunning = (state: EditalJobState) => state.phase === "general" || state.phase === "role";

// Reads the new PDF one step per request (the same steps as creating a concurso from an edital), picks the
// person's cargo by name, then reads the concurso's other cargos the PDF lists (if asked, one step each) and, when
// the reading is done, reloads the page so the server shows the proposal.
export function RetificationReading({ jobId, initial, roleName, choose }: Props) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [pending, startTransition] = useTransition();
  const active = useRef(false);
  const autoPicked = useRef(false);

  const run = useCallback(async () => {
    if (active.current) return;
    active.current = true;
    setRunning(true);
    setError(null);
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
        if (body.state.phase === "done") router.refresh();
        if (!isRunning(body.state)) break;
      }
    } catch {
      setError("Sem conexão com o site. Confira a internet e tente de novo.");
    } finally {
      active.current = false;
      setRunning(false);
      setRetrying(false);
    }
  }, [jobId, router]);

  const pick = useCallback(
    (index: number) =>
      startTransition(async () => {
        const result = await choose(index);
        if (result.error) {
          setError(result.error);
          return;
        }
        setState((current) => ({ ...current, roleIndex: index, role: undefined, phase: "role" }));
        void run();
      }),
    [choose, run],
  );

  const general = state.general;
  const match = general ? general.roles.findIndex((r) => roleKey(r.name) === roleKey(roleName)) : -1;

  // Resumes the reading where it stopped, also when the page comes back from the hidden Activity.
  useEffect(() => {
    if (!isRunning(initial)) return;
    const timer = setTimeout(() => void run(), 0);
    return () => clearTimeout(timer);
  }, [initial, run]);

  // The cargo already in the concurso is read without asking, when the new edital has it under the same name.
  useEffect(() => {
    if (state.phase !== "choose_role" || match < 0 || autoPicked.current) return;
    autoPicked.current = true;
    const timer = setTimeout(() => pick(match), 0);
    return () => clearTimeout(timer);
  }, [state.phase, match, pick]);

  const extras = state.phase === "general" || state.phase === "choose_role" ? [] : extraRoles(state);
  const extrasDone = extras.filter((r) => r.status !== "pending").length;
  const mainDone = state.phase === "done" || (state.phase === "role" && Boolean(state.role));
  const steps = [
    { key: "general", label: `Dados gerais e cargos (${state.pages} páginas)`, done: state.phase !== "general", current: state.phase === "general" },
    { key: "role", label: `Conteúdo e regras de “${roleName}”`, done: mainDone, current: state.phase === "role" && !mainDone },
    ...(extras.length > 0
      ? [
          {
            key: "extra",
            label: `Outros cargos do concurso: ${extrasDone} de ${extras.length}`,
            done: state.phase === "done",
            current: state.phase === "role" && mainDone,
          },
        ]
      : []),
  ];

  return (
    <div className="grid gap-4">
      <ol className="grid gap-2" aria-live="polite">
        {steps.map((step) => {
          const current = step.current;
          return (
            <li key={step.key} className="flex items-center gap-2">
              {step.done ? (
                <CircleCheck className="size-5 text-primary" aria-hidden />
              ) : current && running ? (
                <LoaderCircle className="size-5 animate-spin text-muted-foreground" aria-hidden />
              ) : (
                <FileText className="size-5 text-muted-foreground" aria-hidden />
              )}
              <span className={step.done ? "" : current ? "font-medium" : "text-muted-foreground"}>
                {step.label}
                {step.done ? " — pronto" : current && running ? " — lendo…" : ""}
              </span>
            </li>
          );
        })}
        {running && (
          <li className="text-sm text-muted-foreground">
            {retrying
              ? "A IA está ocupada agora. Tentando de novo em meio minuto…"
              : "Costuma levar de 1 a 4 minutos por etapa. Pode sair da página: ao voltar, a leitura continua."}
          </li>
        )}
      </ol>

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

      {general && state.phase === "choose_role" && match < 0 && (
        <section aria-labelledby="retification-roles" className="grid gap-3">
          <h4 id="retification-roles" className="font-sans text-base font-semibold">
            Qual destes é o seu cargo?
          </h4>
          <p className="text-sm text-muted-foreground">
            A IA não achou “{roleName}” com o mesmo nome no novo edital. Escolha o cargo correspondente para comparar.
          </p>
          <ul className="grid gap-2">
            {general.roles.map((r, index) => (
              <li key={`${r.name}-${index}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                <span className="font-medium">{r.name}</span>
                <Button variant="outline" disabled={pending || running} onClick={() => pick(index)}>
                  Escolher
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {general && state.phase === "done" && general.roles.length === 0 && (
        <p className="text-sm text-muted-foreground">A IA não achou cargos no novo PDF. Atualize os dados à mão.</p>
      )}
    </div>
  );
}
