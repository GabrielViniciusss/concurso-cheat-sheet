"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlarmClock, CircleAlert, CloudOff, Check, Loader2, Send, Timer } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { SaveResult } from "@/app/(app)/concursos/[id]/discursiva/actions";
import { CHARS_PER_LINE, MAX_TEXT, countWords, estimateLines, formatElapsed, lineStatus } from "@/lib/essays/model";
import { cn } from "@/lib/utils";

type Status = "saved" | "dirty" | "saving" | "error";

const AUTOSAVE_MS = 1_500;
const backupKey = (id: string) => `discursiva:${id}`;

function readBackup(id: string): { text: string; at: number } | null {
  try {
    const raw = localStorage.getItem(backupKey(id));
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed.text === "string" && typeof parsed.at === "number" ? parsed : null;
  } catch {
    return null;
  }
}

function writeBackup(id: string, text: string) {
  try {
    localStorage.setItem(backupKey(id), JSON.stringify({ text, at: Date.now() }));
  } catch {
    // Storage full or blocked: the server copy still exists.
  }
}

export function clearBackup(id: string) {
  try {
    localStorage.removeItem(backupKey(id));
  } catch {}
}

// The writing area: autosave (server + a copy on this device), a timer counted from started_at, word and line counts.
export function EssayWriter({
  attemptId,
  initialText,
  updatedAt,
  startedAt,
  limitMinutes,
  minLines,
  maxLines,
  save,
  submit,
}: {
  attemptId: string;
  initialText: string;
  updatedAt: string;
  startedAt: string;
  limitMinutes: number | null;
  minLines: number | null;
  maxLines: number | null;
  save: (attemptId: string, text: string) => Promise<SaveResult>;
  submit: (attemptId: string, text: string) => Promise<SaveResult>;
}) {
  const router = useRouter();
  const [text, setText] = useState(initialText);
  const [status, setStatus] = useState<Status>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, startSubmit] = useTransition();
  const textRef = useRef(initialText);
  const savedRef = useRef(initialText);
  const savingRef = useRef(false);

  const flush = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    try {
      // Typing goes on while a save is in flight: keep saving until the server has the latest text.
      while (textRef.current !== savedRef.current) {
        const value = textRef.current;
        setStatus("saving");
        let result: SaveResult;
        try {
          result = await save(attemptId, value);
        } catch {
          setStatus("error");
          setSaveError("Sem conexão com o site. Seu texto está guardado neste aparelho; tentamos de novo quando a conexão voltar.");
          return;
        }
        if (!result.ok) {
          setStatus("error");
          setSaveError(result.error);
          if (result.submitted) router.refresh();
          return;
        }
        savedRef.current = value;
        setSaveError(null);
      }
      setStatus("saved");
    } finally {
      savingRef.current = false;
    }
  }, [attemptId, router, save]);

  // A copy on this device newer than the server's (written offline, or the tab closed before saving) wins.
  useEffect(() => {
    const backup = readBackup(attemptId);
    if (backup && backup.text !== savedRef.current && backup.at > Date.parse(updatedAt) && backup.text !== textRef.current) {
      textRef.current = backup.text;
      setText(backup.text);
      setStatus("dirty");
      setRestored(true);
    }
  }, [attemptId, updatedAt]);

  useEffect(() => {
    if (text === savedRef.current) return;
    const timer = setTimeout(() => void flush(), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [text, flush]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const interval = setInterval(tick, 1_000);
    const retry = () => void flush();
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    const onLeave = (event: BeforeUnloadEvent) => {
      if (textRef.current !== savedRef.current) event.preventDefault();
    };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onLeave);
      // Leaving the page (or hiding it): save what is left.
      if (textRef.current !== savedRef.current) void flush();
    };
  }, [flush]);

  function change(value: string) {
    const next = value.slice(0, MAX_TEXT);
    textRef.current = next;
    setText(next);
    setStatus("dirty");
    writeBackup(attemptId, next);
  }

  const words = countWords(text);
  const lines = estimateLines(text);
  const lineState = lineStatus(lines, minLines, maxLines);
  const elapsed = now === null ? null : Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000));
  const remaining = elapsed === null || !limitMinutes ? null : limitMinutes * 60 - elapsed;
  const overtime = remaining !== null && remaining <= 0;

  function send() {
    setSubmitError(null);
    startSubmit(async () => {
      try {
        const result = await submit(attemptId, textRef.current);
        if (!result.ok) {
          setSubmitError(result.error);
          if (result.submitted) router.refresh();
          return;
        }
        savedRef.current = textRef.current;
        clearBackup(attemptId);
        toast.success("Texto enviado. Agora confira o espelho ou peça a correção.");
        router.refresh();
      } catch {
        setSubmitError("Sem conexão com o site. Seu texto continua aqui; tente de novo.");
      }
    });
  }

  return (
    <div className="grid gap-3">
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-background/95 px-3 py-2 text-sm backdrop-blur" role="group" aria-label="Andamento">
        <span className={cn("flex items-center gap-1.5 font-medium tabular-nums", overtime && "rounded-sm bg-highlight/70 px-1 text-highlight-foreground")}>
          {remaining !== null ? <AlarmClock className="size-4" aria-hidden /> : <Timer className="size-4" aria-hidden />}
          {elapsed === null ? "—" : remaining !== null ? (overtime ? `Tempo esgotado (+${formatElapsed(-remaining)})` : `Faltam ${formatElapsed(remaining)}`) : formatElapsed(elapsed)}
        </span>
        <span className="tabular-nums">{words} palavras</span>
        <span className={cn("tabular-nums", lineState && lineState !== "ok" && "rounded-sm bg-highlight/70 px-1 text-highlight-foreground")}>
          ~{lines} linhas
          {minLines || maxLines ? ` (${[minLines && `mín. ${minLines}`, maxLines && `máx. ${maxLines}`].filter(Boolean).join(", ")})` : ""}
        </span>
        <SaveStatus status={status} onRetry={() => void flush()} />
      </div>

      {overtime && (
        <Alert role="alert">
          <AlarmClock aria-hidden />
          <AlertDescription>O tempo que você escolheu acabou. Seu texto continua aqui: termine e envie quando quiser (o tempo usado fica no histórico).</AlertDescription>
        </Alert>
      )}
      {restored && (
        <Alert role="status">
          <Check aria-hidden />
          <AlertDescription>Recuperamos o texto guardado neste aparelho, mais novo que o do site. Ele será salvo agora.</AlertDescription>
        </Alert>
      )}
      {status === "error" && saveError && (
        <Alert variant="destructive">
          <CloudOff aria-hidden />
          <AlertDescription>{saveError}</AlertDescription>
        </Alert>
      )}

      <label htmlFor="essay-text" className="sr-only">
        Seu texto
      </label>
      <Textarea
        id="essay-text"
        value={text}
        onChange={(event) => change(event.target.value)}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
            event.preventDefault();
            void flush();
          }
        }}
        lang="pt-BR"
        spellCheck
        maxLength={MAX_TEXT}
        aria-describedby="essay-help"
        placeholder="Escreva aqui como na folha de resposta. Cada parágrafo começa numa linha nova."
        className="min-h-[60dvh] w-full resize-y bg-card px-4 py-3 text-[1.05rem] leading-8"
      />
      <p id="essay-help" className="text-sm text-muted-foreground">
        Linhas estimadas como na folha manuscrita (cerca de {CHARS_PER_LINE} caracteres por linha; cada parágrafo começa numa linha nova).
        {lineState === "short" && " Está abaixo do mínimo de linhas: a banca pode zerar ou descontar."}
        {lineState === "long" && " Passou do máximo de linhas: o que passar não é lido pelo corretor."}
      </p>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button size="lg" disabled={!text.trim() || submitting}>
              {submitting ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />} Enviar
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Enviar o texto?</AlertDialogTitle>
              <AlertDialogDescription>
                Depois de enviar, o texto não muda mais. São {words} palavras e cerca de {lines} linhas
                {elapsed !== null ? `, em ${formatElapsed(elapsed)}` : ""}.
                {lineState === "short" && ` Atenção: abaixo do mínimo de ${minLines} linhas.`}
                {lineState === "long" && ` Atenção: acima do máximo de ${maxLines} linhas.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {submitError && (
              <Alert variant="destructive">
                <CircleAlert aria-hidden />
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel>Continuar escrevendo</AlertDialogCancel>
              <Button onClick={send} disabled={submitting} aria-busy={submitting}>
                {submitting && <Loader2 className="animate-spin" aria-hidden />} {submitting ? "Enviando…" : "Enviar"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

function SaveStatus({ status, onRetry }: { status: Status; onRetry: () => void }) {
  return (
    <span className="ml-auto flex items-center gap-1.5 text-muted-foreground" role="status" aria-live="polite">
      {status === "saved" && (
        <>
          <Check className="size-4 text-primary" aria-hidden /> Salvo
        </>
      )}
      {status === "dirty" && "Alterações não salvas"}
      {status === "saving" && (
        <>
          <Loader2 className="size-4 animate-spin" aria-hidden /> Salvando…
        </>
      )}
      {status === "error" && (
        <>
          <CloudOff className="size-4 text-destructive" aria-hidden /> Não salvo
          <Button type="button" variant="outline" size="sm" className="ml-1 h-10 sm:h-8" onClick={onRetry}>
            Tentar de novo
          </Button>
        </>
      )}
    </span>
  );
}
