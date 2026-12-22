"use client";

import { useState, useTransition, type ReactNode } from "react";
import { CircleCheck, CircleX, Loader2, RotateCcw, Ban, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MarkdownView } from "@/components/materials/markdown-view";
import { answerQuestion } from "@/app/(app)/questoes/actions";
import { answerLabel, type QuestionFormat } from "@/lib/questions/model";
import { cn } from "@/lib/utils";

export type AnswerState = { choice: string; correct: boolean | null; answer: string | null; explanation: string | null };

type Props = {
  questionId: string;
  format: QuestionFormat;
  options: { letter: string; content: ReactNode }[];
  listId?: string | null;
  /** Last answer, when the person already answered (in this list, when inside one). */
  initial?: AnswerState | null;
  onAnswered?: (result: AnswerState) => void;
  /** The AI that reviewed the question disagrees with the official answer: said after answering. */
  divergence?: boolean;
};

/** Pick an option, confirm, then the option locks and the official answer shows. */
export function AnswerPanel({ questionId, format, options, listId = null, initial = null, onAnswered, divergence = false }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<AnswerState | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const locked = result !== null || pending;
  const name = `answer-${questionId}`;

  function submit() {
    if (!selected) return;
    setError(null);
    startTransition(async () => {
      const response = await answerQuestion(questionId, selected, listId);
      if (response.error || !response.choice) {
        setError(response.error ?? "Algo deu errado. Tente de novo.");
        return;
      }
      const next = { choice: response.choice, correct: response.correct ?? null, answer: response.answer ?? null, explanation: response.explanation ?? null };
      setResult(next);
      onAnswered?.(next);
    });
  }

  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-2" disabled={locked}>
        <legend className="sr-only">Alternativas</legend>
        {options.map(({ letter, content }) => {
          const chosen = (result?.choice ?? selected) === letter;
          const official = result && result.answer === letter;
          const wrongChoice = result && chosen && result.correct === false;
          return (
            <label
              key={letter}
              className={cn(
                "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-card px-3 py-2.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
                !result && "hover:bg-muted",
                !result && chosen && "border-primary bg-primary/5",
                official && "border-success bg-success/10",
                wrongChoice && "border-destructive bg-destructive/10",
                locked && "cursor-default",
              )}
            >
              <input
                type="radio"
                name={name}
                value={letter}
                checked={chosen}
                onChange={() => setSelected(letter)}
                className="sr-only"
              />
              <span
                aria-hidden
                className={cn(
                  "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border text-sm font-semibold",
                  chosen && !result && "border-primary bg-primary text-primary-foreground",
                  official && "border-success bg-success text-success-foreground",
                  wrongChoice && "border-destructive bg-destructive text-white",
                )}
              >
                {format === "true_false" ? letter : letter}
              </span>
              <span className="min-w-0 flex-1 pt-0.5 [&_.md>p:last-child]:mb-0">{content}</span>
              {official && <CircleCheck className="mt-1 size-5 shrink-0 text-success" aria-label="Gabarito" />}
              {wrongChoice && <CircleX className="mt-1 size-5 shrink-0 text-destructive" aria-label="Sua resposta" />}
            </label>
          );
        })}
      </fieldset>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      {result ? (
        <div className="grid gap-3" aria-live="polite">
          <ResultLine result={result} format={format} />
          {divergence && (
            <p className="flex items-start gap-2 rounded-lg border border-highlight bg-highlight/20 px-3 py-2 text-sm">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              A IA discorda do gabarito oficial: confira a explicação.
            </p>
          )}
          {result.explanation && (
            <details className="rounded-lg border bg-muted/40 p-4">
              <summary className="cursor-pointer text-sm font-medium">Explicação</summary>
              <MarkdownView content={result.explanation} className="mt-3 text-[0.95rem]" />
            </details>
          )}
          <div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setResult(null);
                setSelected(null);
              }}
            >
              <RotateCcw aria-hidden /> Responder de novo
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={submit} disabled={!selected || pending} aria-busy={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            {pending ? "Conferindo…" : "Responder"}
          </Button>
          {!selected && <span className="text-sm text-muted-foreground">Escolha uma alternativa.</span>}
        </div>
      )}
    </div>
  );
}

function ResultLine({ result, format }: { result: AnswerState; format: QuestionFormat }) {
  if (result.correct === null) {
    return (
      <p className="flex items-center gap-2 font-medium text-muted-foreground">
        <Ban className="size-5" aria-hidden /> Questão anulada: não conta acerto nem erro.
      </p>
    );
  }
  return result.correct ? (
    <p className="flex items-center gap-2 font-semibold text-success">
      <CircleCheck className="size-5" aria-hidden /> Você acertou!
    </p>
  ) : (
    <p className="flex flex-wrap items-center gap-x-2 font-semibold text-destructive">
      <CircleX className="size-5" aria-hidden /> Você errou.
      <span className="font-normal text-foreground">Gabarito: {answerLabel(format, result.answer)}.</span>
    </p>
  );
}
