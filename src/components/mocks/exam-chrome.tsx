"use client";

import { useEffect, useRef, useState } from "react";
import { Bookmark, Check, CloudOff, Flag, Loader2, RotateCcw, Timer } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { clock } from "@/lib/mocks/model";
import { cn } from "@/lib/utils";
import type { SaveStatus, SessionItem } from "./use-mock-session";

const WARNINGS = [10 * 60_000, 5 * 60_000, 60_000];

/** Remaining time; says it out loud (screen readers) at 10, 5 and 1 minute. */
export function MockTimer({ remaining, className }: { remaining: number | null; className?: string }) {
  const [announce, setAnnounce] = useState("");
  const said = useRef(new Set<number>());

  useEffect(() => {
    if (remaining === null) return;
    for (const mark of WARNINGS) {
      if (remaining <= mark && remaining > mark - 5000 && !said.current.has(mark)) {
        said.current.add(mark);
        setAnnounce(mark === 60_000 ? "Falta 1 minuto." : `Faltam ${mark / 60_000} minutos.`);
      }
    }
  }, [remaining]);

  if (remaining === null) {
    return (
      <p className={cn("flex items-center gap-2 text-sm text-muted-foreground", className)}>
        <Timer className="size-4" aria-hidden /> Sem cronômetro
      </p>
    );
  }
  const low = remaining <= 5 * 60_000;
  return (
    <div className={className}>
      <p
        className={cn(
          "inline-flex items-center gap-2 rounded-lg px-2 py-1 font-mono text-lg font-semibold tabular-nums",
          low && "bg-highlight text-highlight-foreground",
        )}
      >
        <Timer className="size-5" aria-hidden />
        <span className="sr-only">Tempo restante: </span>
        {clock(remaining)}
      </p>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}

export function SaveBadge({ status, onRetry }: { status: SaveStatus | undefined; onRetry: () => void }) {
  if (!status) return null;
  if (status === "saving") {
    return (
      <span className="inline-flex items-center gap-1 text-sm text-muted-foreground" role="status">
        <Loader2 className="size-3.5 animate-spin" aria-hidden /> Salvando…
      </span>
    );
  }
  if (status === "saved") {
    return (
      <span className="inline-flex items-center gap-1 text-sm text-muted-foreground" role="status">
        <Check className="size-3.5 text-success" aria-hidden /> Salvo
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 text-sm text-destructive" role="alert">
      <CloudOff className="size-4" aria-hidden /> Não salvou.
      <Button type="button" variant="outline" size="sm" className="min-h-10" onClick={onRetry}>
        <RotateCcw aria-hidden /> Tentar de novo
      </Button>
    </span>
  );
}

export function MarkToggle({ marked, onToggle, compact = false }: { marked: boolean; onToggle: () => void; compact?: boolean }) {
  return (
    <Button
      type="button"
      variant={marked ? "secondary" : "ghost"}
      size={compact ? "icon" : "default"}
      aria-pressed={marked}
      aria-label={compact ? "Marcar para revisar" : undefined}
      onClick={onToggle}
      className={cn(marked && "bg-highlight text-highlight-foreground hover:bg-highlight/80")}
    >
      <Flag className={cn(marked && "fill-current")} aria-hidden />
      {!compact && (marked ? "Marcada para revisar" : "Marcar para revisar")}
    </Button>
  );
}

/** Numbers of every question: answered filled, marked with a flag, the current one outlined. */
export function Navigator({ items, current, onGo }: { items: SessionItem[]; current: number; onGo: (index: number) => void }) {
  return (
    <nav aria-label="Questões do simulado" className="grid gap-3">
      <ol className="grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1.5">
        {items.map((item, index) => {
          const states = [item.choice ? "respondida" : "em branco", item.marked ? "marcada para revisar" : null].filter(Boolean).join(", ");
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onGo(index)}
                aria-current={index === current ? "step" : undefined}
                aria-label={`Questão ${item.position}, ${states}`}
                className={cn(
                  "relative grid size-10 place-items-center rounded-lg border text-sm font-medium tabular-nums hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2",
                  item.choice && "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
                  index === current && "ring-2 ring-ring ring-offset-2 ring-offset-background",
                )}
              >
                {item.position}
                {item.marked && (
                  <Bookmark className="absolute -top-1.5 -right-1 size-4 fill-highlight text-highlight-foreground" aria-hidden />
                )}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-primary" aria-hidden /> Respondida
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm border" aria-hidden /> Em branco
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Bookmark className="size-3.5 fill-highlight text-highlight-foreground" aria-hidden /> Para revisar
        </span>
      </p>
    </nav>
  );
}

function numbers(list: SessionItem[]) {
  if (list.length > 20) return `${list.slice(0, 20).map((i) => i.position).join(", ")} e mais ${list.length - 20}`;
  return list.map((i) => i.position).join(", ");
}

/** "Finalizar", asking first, with the blanks and the marked questions. */
export function FinishButton({ items, onFinish, pending, className }: { items: SessionItem[]; onFinish: () => void; pending: boolean; className?: string }) {
  const blank = items.filter((i) => !i.choice);
  const marked = items.filter((i) => i.marked);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" className={className} disabled={pending} aria-busy={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {pending ? "Finalizando…" : "Finalizar"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Finalizar o simulado?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="grid gap-2">
              <p>
                Você respondeu {items.length - blank.length} de {items.length}. Depois de finalizar, as respostas não mudam mais e o
                gabarito aparece.
              </p>
              {blank.length > 0 && (
                <p>
                  <strong>Em branco ({blank.length}):</strong> {numbers(blank)}.
                </p>
              )}
              {marked.length > 0 && (
                <p>
                  <strong>Marcadas para revisar ({marked.length}):</strong> {numbers(marked)}.
                </p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Continuar a prova</AlertDialogCancel>
          <Button type="button" onClick={onFinish} disabled={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            Finalizar
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Shown while the database grades: the page changes to the result right after. */
export function FinishingOverlay({ show, timeUp }: { show: boolean; timeUp: boolean }) {
  if (!show) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background/80 p-6 backdrop-blur-sm" role="alert" aria-live="assertive">
      <p className="flex items-center gap-3 rounded-xl border bg-card px-5 py-4 text-lg font-medium shadow-sm">
        <Loader2 className="size-5 animate-spin" aria-hidden />
        {timeUp ? "O tempo acabou. Corrigindo…" : "Corrigindo…"}
      </p>
    </div>
  );
}
