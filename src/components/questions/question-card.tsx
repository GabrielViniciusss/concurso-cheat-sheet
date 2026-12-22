import Link from "next/link";
import { ChevronRight, Users } from "lucide-react";
import { MarkdownView } from "@/components/materials/markdown-view";
import { aiAvailable } from "@/lib/ai";
import { AnswerPanel, type AnswerState } from "./answer-panel";
import { AskAi } from "./ask-ai";
import { MarkButtons } from "./mark-buttons";
import { QuestionSource, QuestionTags, QuestionText } from "./question-body";
import { QuestionDoubts } from "./saved-doubts";
import { accuracy } from "@/lib/questions/model";
import type { Question } from "@/lib/questions/queries";

export function initialAnswer(question: Question): AnswerState | null {
  if (!question.mine.lastChoice || !question.key) return null;
  return {
    choice: question.mine.lastChoice,
    correct: question.mine.lastCorrect,
    answer: question.key.answer,
    explanation: question.key.explanation,
  };
}

export function QuestionStats({ question }: { question: Question }) {
  const { firstAnswers, firstCorrect, difficult } = question.stats;
  const hard = difficult > 0 ? ` · ${difficult === 1 ? "1 achou difícil" : `${difficult} acharam difícil`}` : "";
  if (!firstAnswers) return <p className="text-sm text-muted-foreground">Ninguém respondeu ainda{hard}.</p>;
  const rate = accuracy(firstCorrect, firstAnswers);
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <Users className="size-4 shrink-0" aria-hidden />
      <span>
        {firstAnswers === 1 ? "1 pessoa respondeu" : `${firstAnswers} pessoas responderam`} · {rate}% acertaram de primeira
        {hard}
      </span>
    </p>
  );
}

type Props = {
  question: Question;
  bookletUrl?: string | null;
  listId?: string | null;
  /** Answer state to start from (a list passes only answers given inside it). */
  initial?: AnswerState | null;
  /** Position shown as a heading, e.g. "Questão 3 de 20". */
  heading?: string;
  link?: boolean;
  headingLevel?: "h1" | "h2" | "h3";
};

export function QuestionCard({ question, bookletUrl, listId, initial, heading, link = true, headingLevel = "h2" }: Props) {
  const Heading = headingLevel;
  const title = heading ?? (question.number ? `Questão ${question.number}` : "Questão");
  const ai = aiAvailable();
  return (
    <article className="grid gap-4 rounded-xl border bg-card p-4 sm:p-6" aria-labelledby={`q-${question.id}`}>
      <header className="grid gap-2">
        <div className="flex items-start justify-between gap-3">
          <Heading id={`q-${question.id}`} className="text-base font-semibold">
            {title}
          </Heading>
          {link && (
            <Link
              href={`/questoes/${question.id}`}
              className="-my-2 inline-flex min-h-10 shrink-0 items-center gap-1 text-sm text-primary hover:underline"
            >
              Abrir <ChevronRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>
        <QuestionSource question={question} />
        <QuestionTags question={question} />
      </header>

      <QuestionText question={question} bookletUrl={bookletUrl} />

      <AnswerPanel
        questionId={question.id}
        format={question.format}
        listId={listId}
        initial={initial === undefined ? initialAnswer(question) : initial}
        divergence={question.flags.includes("ai_divergence")}
        options={question.options.map((o) => ({
          letter: o.letter,
          content: question.format === "true_false" ? o.text : <MarkdownView content={o.text} />,
        }))}
      />

      {(ai || question.doubts.length > 0) && (
        <div className="grid gap-3">
          {ai && (
            <div>
              <AskAi
                questionId={question.id}
                label={question.number ? `Questão ${question.number}` : "Questão"}
                format={question.format}
                last={question.mine.lastChoice ? { choice: question.mine.lastChoice, correct: question.mine.lastCorrect } : null}
              />
            </div>
          )}
          <QuestionDoubts doubts={question.doubts} shared={question.shared} />
        </div>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <MarkButtons
          questionId={question.id}
          initial={{ difficult: question.mine.marks.difficult, review: question.mine.marks.review, favorite: question.mine.marks.favorite }}
        />
        <QuestionStats question={question} />
      </footer>
    </article>
  );
}
