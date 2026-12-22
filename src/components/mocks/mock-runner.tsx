"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Eraser, ListOrdered } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FinishButton, FinishingOverlay, MarkToggle, MockTimer, Navigator, SaveBadge } from "./exam-chrome";
import { useMockSession, type SessionItem } from "./use-mock-session";

export type RunnerQuestion = {
  /** Base text, figure crop and stem, rendered on the server (never the answer key). */
  body: ReactNode;
  options: { letter: string; content: ReactNode }[];
};

type Props = {
  userExamId: string;
  mockId: string;
  deadlineAt: string | null;
  serverNow: number;
  items: SessionItem[];
  blocks: string[];
  questions: Record<string, RunnerQuestion | undefined>;
};

/** Exam mode with questions on screen: one at a time, navigator, timer, marks, finish. No key, no AI, no forum. */
export function MockRunner({ userExamId, mockId, deadlineAt, serverNow, items: initial, blocks, questions }: Props) {
  const session = useMockSession({ userExamId, mockId, items: initial, deadlineAt, serverNow });
  const { items, status, remaining, choose, mark, retry, finish, finishing } = session;
  const [index, setIndex] = useState(() => Math.max(0, initial.findIndex((i) => !i.choice)));
  const [showNav, setShowNav] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const item = items[index];
  const question = item ? questions[item.id] : undefined;
  const answered = items.filter((i) => i.choice).length;

  useEffect(() => {
    if (!moved.current) return;
    top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    top.current?.focus({ preventScroll: true });
  }, [index]);

  const go = (next: number) => {
    moved.current = true;
    setIndex(Math.min(items.length - 1, Math.max(0, next)));
    setShowNav(false);
  };

  if (!item) return null;
  const blockName = blocks.length > 1 ? blocks[item.block] : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-6">
      <FinishingOverlay show={finishing} timeUp={remaining !== null && remaining <= 0} />

      {/* Phone: timer and progress stay on top while scrolling. */}
      <div className="sticky top-14 z-20 -mx-4 flex items-center justify-between gap-3 border-b bg-background/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 md:top-0 md:-mx-10 md:px-10 lg:hidden">
        <MockTimer remaining={remaining} />
        <span className="text-sm text-muted-foreground tabular-nums">
          {answered}/{items.length}
        </span>
        <Button type="button" variant="outline" onClick={() => setShowNav((v) => !v)} aria-expanded={showNav} aria-controls="mock-nav-phone">
          <ListOrdered aria-hidden /> Questões
        </Button>
      </div>
      {showNav && (
        <div id="mock-nav-phone" className="rounded-xl border bg-card p-4 lg:hidden">
          <Navigator items={items} current={index} onGo={go} />
        </div>
      )}

      <div ref={top} tabIndex={-1} className="grid scroll-mt-32 gap-4 outline-none md:scroll-mt-20 lg:scroll-mt-6">
        <article className="grid gap-5 rounded-xl border bg-card p-4 sm:p-6" aria-labelledby="mock-question-title">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="grid gap-0.5">
              <h2 id="mock-question-title" className="text-lg font-semibold">
                Questão {item.position} <span className="font-normal text-muted-foreground">de {items.length}</span>
              </h2>
              {blockName && <p className="text-sm text-muted-foreground">{blockName}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SaveBadge status={status[item.id]} onRetry={() => retry(item.id)} />
              <MarkToggle marked={item.marked} onToggle={() => mark(item.id, !item.marked)} />
            </div>
          </header>

          {question ? (
            <>
              {question.body}
              <fieldset className="grid gap-2">
                <legend className="sr-only">Alternativas da questão {item.position}</legend>
                {question.options.map(({ letter, content }) => {
                  const chosen = item.choice === letter;
                  return (
                    <label
                      key={letter}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-card px-3 py-2.5 transition-colors hover:bg-muted has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
                        chosen && "border-primary bg-primary/5 hover:bg-primary/10",
                      )}
                    >
                      <input
                        type="radio"
                        name={`mock-${item.id}`}
                        value={letter}
                        checked={chosen}
                        onChange={() => choose(item.id, letter)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden
                        className={cn(
                          "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border text-sm font-semibold",
                          chosen && "border-primary bg-primary text-primary-foreground",
                        )}
                      >
                        {letter}
                      </span>
                      <span className="min-w-0 flex-1 pt-0.5 [&_.md>p:last-child]:mb-0">{content}</span>
                    </label>
                  );
                })}
              </fieldset>
              {item.choice && (
                <div>
                  <Button type="button" variant="ghost" size="sm" className="min-h-10" onClick={() => choose(item.id, null)}>
                    <Eraser aria-hidden /> Deixar em branco
                  </Button>
                </div>
              )}
            </>
          ) : (
            <p className="text-muted-foreground">Esta questão saiu do banco depois que o simulado foi montado. Ela fica em branco.</p>
          )}
        </article>

        <div className="flex items-center justify-between gap-3">
          <Button type="button" variant="outline" onClick={() => go(index - 1)} disabled={index === 0}>
            <ChevronLeft aria-hidden /> Anterior
          </Button>
          {index < items.length - 1 ? (
            <Button type="button" variant="outline" onClick={() => go(index + 1)}>
              Próxima <ChevronRight aria-hidden />
            </Button>
          ) : (
            <FinishButton items={items} onFinish={finish} pending={finishing} />
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Cada resposta é salva na hora. Se a página fechar, volte aqui: o tempo continua correndo e as respostas ficam. O gabarito, a
          dúvida com a IA e o fórum abrem depois de finalizar.
        </p>
      </div>

      <aside className="hidden gap-5 rounded-xl border bg-card p-4 lg:sticky lg:top-6 lg:grid lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto">
        <MockTimer remaining={remaining} />
        <p className="text-sm text-muted-foreground tabular-nums">
          {answered} de {items.length} respondidas
        </p>
        <Navigator items={items} current={index} onGo={go} />
        <FinishButton items={items} onFinish={finish} pending={finishing} className="w-full" />
      </aside>
      <div className="lg:hidden">
        <FinishButton items={items} onFinish={finish} pending={finishing} className="w-full" />
      </div>
    </div>
  );
}
