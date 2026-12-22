"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, RotateCcw, Sparkles, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ClassifySummary } from "@/lib/questions/ai-classify";

type Response = { summary?: ClassifySummary & { busy?: boolean }; error?: string; code?: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * "Classificar com IA" on the conference screen: the browser asks for one chunk at a time, so each request fits in
 * the route's time limit, and the progress is saved on the server (coming back continues where it stopped).
 */
export function AiClassifyPanel({ examId, total, chunk, initial }: { examId: string; total: number; chunk: number; initial: ClassifySummary | null }) {
  const router = useRouter();
  const [summary, setSummary] = useState<ClassifySummary | null>(initial);
  const [overwrite, setOverwrite] = useState(false);
  const [running, setRunning] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(initial && !initial.finished ? initial.error : null);
  const active = useRef(false);
  const stop = useRef(false);

  async function run(jobId: string | null, replace = overwrite) {
    if (active.current) return;
    active.current = true;
    stop.current = false;
    setRunning(true);
    setError(null);
    let busyRetries = 0;
    let current = jobId;
    try {
      while (!stop.current) {
        const res = await fetch(`/api/ai/exams/${examId}/classify`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(current ? { jobId: current } : { overwrite: replace }),
        });
        const body = (await res.json().catch(() => ({ error: "A classificação não respondeu. Tente de novo." }))) as Response;
        // The free AI tier is often busy for a minute: wait and retry a couple of times before asking.
        if (res.status === 503 && body.code === "unavailable" && busyRetries < 2) {
          busyRetries++;
          setWaiting(true);
          await sleep(20_000);
          setWaiting(false);
          continue;
        }
        if (!res.ok || !body.summary) {
          setError(body.error ?? "A classificação falhou. Tente de novo.");
          break;
        }
        busyRetries = 0;
        current = body.summary.jobId;
        setSummary(body.summary);
        if (body.summary.busy) {
          await sleep(5_000);
          continue;
        }
        if (body.summary.finished) break;
      }
    } catch {
      setError("Sem conexão com o site. Confira a internet e tente de novo.");
    } finally {
      active.current = false;
      setRunning(false);
      setWaiting(false);
      router.refresh();
    }
  }

  const pending = summary && !summary.finished;
  const done = summary?.done ?? 0;
  const count = summary?.total ?? total;

  return (
    <section aria-labelledby="ai-classify-title" className="grid gap-3 rounded-xl border bg-card p-4">
      <div className="grid gap-1">
        <h2 id="ai-classify-title" className="flex items-center gap-2 font-semibold">
          <Sparkles className="size-4 text-primary" aria-hidden /> Classificar com IA
        </h2>
        <p className="text-sm text-muted-foreground">
          A IA sugere matéria, assunto, dificuldade e uma explicação. O gabarito não muda: se a IA discordar dele, a questão
          fica marcada para você conferir.
        </p>
      </div>

      <div aria-live="polite" className="grid gap-2">
        {summary && (
          <div className="grid gap-1.5">
            <div
              role="progressbar"
              aria-label="Questões classificadas"
              aria-valuemin={0}
              aria-valuemax={count}
              aria-valuenow={done}
              className="h-2 overflow-hidden rounded-full bg-muted"
            >
              <div className="h-full bg-primary transition-[width]" style={{ width: `${count ? Math.round((done / count) * 100) : 0}%` }} />
            </div>
            <p className="text-sm">
              {running ? (
                <span className="inline-flex items-center gap-1.5">
                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                  {waiting ? "A IA está ocupada. Tentando de novo em alguns segundos…" : `Classificando ${done} de ${count}…`}
                </span>
              ) : summary.finished ? (
                `Pronto: ${plural(count, "questão analisada", "questões analisadas")}.`
              ) : (
                `Parou em ${done} de ${count}.`
              )}
            </p>
            {(summary.filled > 0 || summary.divergent > 0 || summary.skipped > 0) && (
              <p className="text-sm text-muted-foreground">
                {[
                  summary.filled > 0 && `${plural(summary.filled, "questão recebeu", "questões receberam")} sugestões`,
                  summary.divergent > 0 && `${summary.divergent} com divergência do gabarito (em "Para conferir")`,
                  summary.skipped > 0 && `${plural(summary.skipped, "ficou", "ficaram")} sem resposta da IA`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                .
              </p>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>

      {running ? (
        <>
          <p className="text-sm text-muted-foreground">Cada parte de {chunk} questões leva de alguns segundos a um minuto. Pode sair da página: ao voltar, continue de onde parou.</p>
          <Button type="button" variant="outline" onClick={() => (stop.current = true)}>
            <Square aria-hidden /> Parar depois desta parte
          </Button>
        </>
      ) : pending ? (
        <div className="grid gap-2">
          <Button type="button" onClick={() => void run(summary.jobId)}>
            {error ? <RotateCcw aria-hidden /> : <Sparkles aria-hidden />} {error ? "Tentar de novo" : `Continuar (${done} de ${count})`}
          </Button>
          <Button type="button" variant="ghost" onClick={() => void run(null, summary.overwrite)}>
            Recomeçar do início
          </Button>
        </div>
      ) : (
        <div className="grid gap-3">
          <label className="flex min-h-10 cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
            <span>Substituir o que já está preenchido (sem marcar, a IA só preenche o que está em branco)</span>
          </label>
          <Button type="button" onClick={() => void run(null)}>
            <Sparkles aria-hidden /> {summary?.finished ? "Classificar de novo" : `Classificar ${plural(total, "questão", "questões")}`}
          </Button>
        </div>
      )}
    </section>
  );
}
