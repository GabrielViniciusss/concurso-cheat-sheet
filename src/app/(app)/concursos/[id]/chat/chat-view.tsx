"use client";

import Link from "next/link";
import { useActionState, useEffect, useOptimistic, useRef, useState, type ReactNode } from "react";
import { BookOpen, CircleAlert, Loader2, MessageCircle, Sparkles, Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ProposalCard, type CardProposal } from "@/components/proposals/proposal-card";
import type { ChatSource } from "@/lib/chat/tools";
import { clearChat, decideProposal, sendMessage, type ChatFormState } from "./actions";

export type ChatProposal = CardProposal;

export type ChatItem = {
  id: string;
  role: "user" | "assistant";
  text: string;
  body: ReactNode;
  sources: ChatSource[];
  proposals: ChatProposal[];
};

const MAX_MESSAGE = 4000;

const SUGGESTIONS = [
  "Quero montar meu cronograma. O que você precisa saber?",
  "O que eu deveria estudar hoje?",
  "Quais tópicos do edital ainda não têm material?",
  "Monte uma lista com as questões que eu errei.",
];

export function ChatView({
  userExamId,
  examTitle,
  items,
  available,
  usage,
  initialMessage,
}: {
  userExamId: string;
  examTitle: string;
  items: ChatItem[];
  available: boolean;
  usage: { percent: number; blocked: boolean } | null;
  /** From ?mensagem= (e.g. Desempenho's "Propor ajuste no cronograma"): fills the box, never sends by itself. */
  initialMessage?: string;
}) {
  const [text, setText] = useState(initialMessage ?? "");
  const [prefill, setPrefill] = useState(initialMessage);
  if (initialMessage !== prefill) {
    setPrefill(initialMessage);
    if (initialMessage) setText(initialMessage);
  }
  const textarea = useRef<HTMLTextAreaElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const [optimistic, addOptimistic] = useOptimistic<string | null, string>(null, (_, next) => next);
  const [state, formAction, pending] = useActionState(async (prev: ChatFormState, formData: FormData) => {
    addOptimistic(String(formData.get("message") ?? ""));
    const result = await sendMessage(userExamId, prev, formData);
    if (result.error) setText(result.text ?? String(formData.get("message") ?? ""));
    return result;
  }, {});

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [items.length, pending]);

  // The prefilled text is in the box now: drop it from the URL so a reload or a later refresh does not bring it back.
  useEffect(() => {
    if (!initialMessage) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("mensagem")) return;
    url.searchParams.delete("mensagem");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    textarea.current?.focus();
  }, [initialMessage]);

  const fill = (value: string) => {
    setText(value);
    textarea.current?.focus();
  };

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Chat</h2>
          <p className="text-sm text-muted-foreground">
            A IA conhece {examTitle}: edital, materiais, cronograma e seu desempenho. Ela propõe; você aceita ou recusa.
          </p>
        </div>
        {items.length > 0 && (
          <form
            action={clearChat.bind(null, userExamId)}
            onSubmit={(event) => {
              if (!window.confirm("Apagar a conversa deste concurso? As propostas já aceitas continuam valendo.")) event.preventDefault();
            }}
          >
            <Button type="submit" variant="ghost" size="sm">
              <Trash2 aria-hidden /> Limpar conversa
            </Button>
          </form>
        )}
      </div>

      {items.length === 0 && !optimistic && (
        <section className="rounded-xl border border-dashed bg-card/60 p-6">
          <span aria-hidden className="mb-3 grid size-10 place-items-center rounded-full bg-highlight/60 text-highlight-foreground">
            <MessageCircle className="size-5" />
          </span>
          <h3 className="text-lg font-semibold">Comece uma conversa</h3>
          <p className="mt-1 text-muted-foreground">
            Peça um cronograma, uma explicação com base nos seus materiais, um material novo ou uma lista de questões. Nada muda sem
            você aceitar.
          </p>
          {available && (
            <ul className="mt-4 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <Button type="button" variant="outline" size="sm" className="h-auto min-h-10 text-left whitespace-normal" onClick={() => fill(s)}>
                    {s}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <ol className="grid gap-4" aria-label="Mensagens">
        {items.map((item) => (
          <Message key={item.id} item={item} userExamId={userExamId} onAdjust={(title) => fill(`Sobre a proposta “${title}”: `)} />
        ))}
        {optimistic && (
          <>
            <li className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 whitespace-pre-wrap text-primary-foreground">{optimistic}</li>
            <li role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Pensando… pode levar até um minuto.
            </li>
          </>
        )}
      </ol>
      <div ref={bottom} />

      {state.error && !pending && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      {!available ? (
        <Alert>
          <Sparkles aria-hidden />
          <AlertDescription>A IA não está configurada neste site. O resto continua funcionando, e o cronograma pode ser montado na mão.</AlertDescription>
        </Alert>
      ) : usage?.blocked ? (
        <Alert>
          <Sparkles aria-hidden />
          <AlertDescription>A cota de IA deste mês acabou. Ela renova no dia 1º; o resto do site continua funcionando.</AlertDescription>
        </Alert>
      ) : (
        <form
          action={formAction}
          onSubmit={() => setText("")}
          className="sticky bottom-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom)+0.5rem)] grid gap-2 rounded-2xl border bg-card p-3 shadow-sm md:bottom-4"
        >
          <label htmlFor="chat-message" className="sr-only">
            Mensagem
          </label>
          <Textarea
            id="chat-message"
            ref={textarea}
            name="message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && text.trim()) e.currentTarget.form?.requestSubmit();
            }}
            maxLength={MAX_MESSAGE}
            rows={2}
            placeholder="Escreva sua mensagem…"
            disabled={pending}
            className="max-h-48 min-h-12 resize-none border-0 bg-transparent px-1 shadow-none focus-visible:ring-0"
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {usage ? `Cota de IA do mês: ${usage.percent}% usada.` : ""} <span className="hidden md:inline">Ctrl+Enter envia.</span>
            </p>
            <Button type="submit" disabled={pending || !text.trim()} aria-busy={pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              {pending ? "Enviando…" : "Enviar"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function Message({ item, userExamId, onAdjust }: { item: ChatItem; userExamId: string; onAdjust: (title: string) => void }) {
  if (item.role === "user") {
    return <li className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 whitespace-pre-wrap text-primary-foreground">{item.text}</li>;
  }
  return (
    <li className="grid gap-3">
      <div className="max-w-full rounded-2xl rounded-bl-sm border bg-card px-4 py-3">{item.body}</div>
      {item.sources.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Fontes:</span>
          {item.sources.map((s) => (
            <Link
              key={`${s.materialId}-${s.section}`}
              href={`/materiais/${s.materialId}${s.section ? `#s-${s.section}` : ""}`}
              className="inline-flex min-h-8 items-center gap-1 rounded-full border bg-background px-3 hover:bg-muted"
            >
              <BookOpen className="size-3.5" aria-hidden />
              {s.title}
              {s.section ? `, seção ${s.section}` : ""}
            </Link>
          ))}
        </div>
      )}
      {item.proposals.map((p) => (
        <ProposalCard key={p.id} proposal={p} action={decideProposal.bind(null, userExamId, p.id)} onAdjust={onAdjust} />
      ))}
    </li>
  );
}
