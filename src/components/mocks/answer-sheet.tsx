"use client";

import { useState } from "react";
import { ExternalLink, FileText, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { lettersOf } from "@/lib/mocks/model";
import { cn } from "@/lib/utils";
import { FinishButton, FinishingOverlay, MarkToggle, MockTimer, SaveBadge } from "./exam-chrome";
import { PdfPages } from "./pdf-pages";
import { useMockSession, type SessionItem } from "./use-mock-session";

type Props = {
  userExamId: string;
  mockId: string;
  deadlineAt: string | null;
  serverNow: number;
  items: SessionItem[];
  format: "multiple_choice" | "true_false";
  pdfUrl: string | null;
  pdfTitle: string;
};

/** Answer sheet beside the exam PDF: side by side on a computer, "Prova" and "Folha" tabs on a phone. */
export function AnswerSheet({ userExamId, mockId, deadlineAt, serverNow, items: initial, format, pdfUrl, pdfTitle }: Props) {
  const { items, status, remaining, choose, mark, retry, finish, finishing } = useMockSession({ userExamId, mockId, items: initial, deadlineAt, serverNow });
  const [tab, setTab] = useState<"pdf" | "sheet">(pdfUrl ? "pdf" : "sheet");
  const letters = lettersOf(format);
  const answered = items.filter((i) => i.choice).length;

  return (
    <div className="grid gap-4">
      <FinishingOverlay show={finishing} timeUp={remaining !== null && remaining <= 0} />
      <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b bg-background/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 md:top-0 md:-mx-10 md:px-10">
        <MockTimer remaining={remaining} />
        <span className="text-sm text-muted-foreground tabular-nums">
          {answered} de {items.length} respondidas
        </span>
        <div className="flex rounded-lg border p-0.5 lg:hidden" role="tablist" aria-label="Mostrar">
          {(
            [
              ["pdf", "Prova", FileText],
              ["sheet", "Folha", ListChecks],
            ] as const
          ).map(([key, text, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              aria-controls={`sheet-tab-${key}`}
              onClick={() => setTab(key)}
              className={cn("flex h-10 items-center gap-1.5 rounded-md px-3 text-sm font-medium", tab === key ? "bg-accent text-accent-foreground" : "text-muted-foreground")}
            >
              <Icon className="size-4" aria-hidden /> {text}
            </button>
          ))}
        </div>
        <FinishButton items={items} onFinish={finish} pending={finishing} className="hidden lg:inline-flex" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section id="sheet-tab-pdf" aria-label="Prova" className={cn("grid gap-3 lg:block", tab === "pdf" ? "block" : "hidden")}>
          {pdfUrl ? (
            <>
              <div className="flex flex-wrap gap-2 lg:mb-3">
                <Button variant="outline" asChild>
                  <a href={pdfUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink aria-hidden /> Abrir PDF
                  </a>
                </Button>
              </div>
              <iframe src={pdfUrl} title={pdfTitle} className="hidden h-[calc(100dvh-10rem)] w-full rounded-xl border bg-card lg:block" />
              <div className="lg:hidden">
                <PdfPages url={pdfUrl} title={pdfTitle} />
              </div>
            </>
          ) : (
            <p className="rounded-xl border bg-card p-4 text-muted-foreground">Não foi possível abrir o PDF agora. Tente recarregar a página.</p>
          )}
        </section>

        <section
          id="sheet-tab-sheet"
          aria-label="Folha de respostas"
          className={cn("grid gap-3 lg:sticky lg:top-20 lg:grid lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:pr-1", tab === "sheet" ? "grid" : "hidden")}
        >
          <ol className="grid gap-1.5">
            {items.map((item) => (
              <li key={item.id} className={cn("grid gap-1 rounded-lg border bg-card px-2 py-1.5", item.marked && "border-highlight")}>
                <fieldset className="flex items-center gap-2">
                  <legend className="sr-only">Questão {item.position}</legend>
                  <span className="w-9 shrink-0 text-right text-sm font-semibold tabular-nums" aria-hidden>
                    {item.position}
                  </span>
                  <div className="flex flex-1 flex-wrap gap-1">
                    {letters.map((letter) => {
                      const chosen = item.choice === letter;
                      return (
                        <label
                          key={letter}
                          className={cn(
                            "grid size-10 cursor-pointer place-items-center rounded-full border text-sm font-semibold hover:bg-muted has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
                            chosen && "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
                          )}
                        >
                          <input
                            type="radio"
                            name={`sheet-${item.id}`}
                            value={letter}
                            checked={chosen}
                            onChange={() => choose(item.id, letter)}
                            onClick={() => chosen && choose(item.id, null)}
                            className="sr-only"
                            aria-label={`${format === "true_false" ? (letter === "C" ? "Certo" : "Errado") : letter}`}
                          />
                          {letter}
                        </label>
                      );
                    })}
                  </div>
                  <MarkToggle compact marked={item.marked} onToggle={() => mark(item.id, !item.marked)} />
                </fieldset>
                {status[item.id] && status[item.id] !== "saved" && (
                  <div className="pl-11">
                    <SaveBadge status={status[item.id]} onRetry={() => retry(item.id)} />
                  </div>
                )}
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted-foreground">
            Toque de novo na letra marcada para deixar em branco. Cada resposta é salva na hora; o gabarito aparece ao finalizar.
          </p>
          <FinishButton items={items} onFinish={finish} pending={finishing} className="w-full lg:hidden" />
        </section>
      </div>
    </div>
  );
}
