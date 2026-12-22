"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { BookOpen, BookmarkCheck, BookmarkPlus, CircleAlert, Loader2, Send, Sparkles, X } from "lucide-react";
import { MarkdownView } from "@/components/materials/markdown-view";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { askQuestionAi, saveDoubt } from "@/app/(app)/questoes/doubt-actions";
import type { DoubtSource } from "@/lib/questions/doubts";
import { DOUBT_SUGGESTIONS, MAX_DOUBT_MESSAGE, whyWrongSuggestion, type DoubtTurn } from "@/lib/questions/doubts-model";
import type { QuestionFormat } from "@/lib/questions/model";

type Message =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "assistant"; text: string; question: string; token: string; sources: DoubtSource[]; truncated: boolean; saved: boolean };

const WIDE = "(min-width: 64rem)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

type Props = {
  questionId: string;
  /** "Questão 12", for the panel title. */
  label: string;
  format: QuestionFormat;
  last: { choice: string; correct: boolean | null } | null;
};

/**
 * "Perguntar à IA" on a question: a side panel on the computer (the question stays usable next to it) and a sheet
 * from the bottom on the phone. The conversation lives here; each message goes to the server with a short history.
 */
export function AskAi({ questionId, label, format, last }: Props) {
  // The page that opened the panel: after navigating away (the old page stays mounted, hidden) it closes.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const pathname = usePathname();
  const open = openAt === pathname;
  const setOpen = (value: boolean) => setOpenAt(value ? pathname : null);
  const wide = useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => false);
  const router = useRouter();
  const id = useId();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [saving, setSaving] = useState<number | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const counter = useRef(0);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length, pending]);

  function send(message: string, askReveal = false) {
    const clean = message.trim();
    if (!clean || pending) return;
    const nextReveal = reveal || askReveal;
    const history: DoubtTurn[] = messages.map((m) => ({ role: m.role, text: m.text }));
    const userMessage: Message = { id: ++counter.current, role: "user", text: clean };
    setMessages((list) => [...list, userMessage]);
    setText("");
    setError(null);
    setReveal(nextReveal);
    startTransition(async () => {
      const result = await askQuestionAi(questionId, { message: clean, history, reveal: nextReveal }).catch(() => null);
      if (!result || !result.ok) {
        setMessages((list) => list.filter((m) => m.id !== userMessage.id));
        setText(clean);
        setError(result?.error ?? "Algo deu errado. Tente de novo.");
        return;
      }
      setMessages((list) => [
        ...list,
        { id: ++counter.current, role: "assistant", text: result.answer, question: clean, token: result.token, sources: result.sources, truncated: result.truncated, saved: false },
      ]);
    });
  }

  async function save(message: Extract<Message, { role: "assistant" }>) {
    setSaving(message.id);
    setError(null);
    const result = await saveDoubt(questionId, message.question, message.text, message.token).catch(() => ({ error: "Algo deu errado. Tente de novo." }));
    setSaving(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    setMessages((list) => list.map((m) => (m.id === message.id && m.role === "assistant" ? { ...m, saved: true } : m)));
    router.refresh();
  }

  const why = whyWrongSuggestion(format, last);
  const suggestions = [...(why ? [{ text: why }] : []), ...DOUBT_SUGGESTIONS.filter((s) => !(s.reveal && last))];

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}>
        <Sparkles aria-hidden /> Perguntar à IA
      </Button>
      <Sheet open={open} onOpenChange={setOpen} modal={!wide}>
        <SheetContent
          side={wide ? "right" : "bottom"}
          showCloseButton={false}
          // On the computer the question stays usable beside the panel: clicking it does not close the panel.
          onInteractOutside={wide ? (event) => event.preventDefault() : undefined}
          className="gap-0 data-[side=bottom]:h-[88dvh] data-[side=bottom]:rounded-t-xl data-[side=right]:w-full data-[side=right]:sm:max-w-md"
        >
          <SheetClose asChild>
            <Button type="button" variant="ghost" size="icon" className="absolute top-2 right-2" aria-label="Fechar">
              <X aria-hidden />
            </Button>
          </SheetClose>
          <SheetHeader className="border-b pr-14">
            <SheetTitle>Dúvida sobre a {label.toLowerCase()}</SheetTitle>
            <SheetDescription>
              A IA vê o enunciado, as alternativas, sua resposta e trechos dos seus materiais. Gasta sua cota de IA.
            </SheetDescription>
          </SheetHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            {messages.length === 0 && !pending && (
              <p className="mb-4 text-sm text-muted-foreground">
                {last
                  ? "Pergunte o que quiser sobre esta questão. Se a IA discordar do gabarito oficial, ela avisa."
                  : "Você ainda não respondeu: a IA dá dicas sem entregar o gabarito, a menos que você peça a resposta."}
              </p>
            )}
            <ol className="grid gap-4" aria-label="Conversa">
              {messages.map((m) =>
                m.role === "user" ? (
                  <li key={m.id} className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 whitespace-pre-wrap text-primary-foreground">
                    {m.text}
                  </li>
                ) : (
                  <li key={m.id} className="grid gap-2">
                    <div className="rounded-2xl rounded-bl-sm border bg-card px-4 py-3">
                      <MarkdownView content={m.text} className="text-[0.95rem]" />
                      {m.truncated && <p className="mt-2 text-xs text-muted-foreground">A resposta foi cortada por ser longa.</p>}
                    </div>
                    {m.sources.length > 0 && (
                      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm" aria-label="Trechos dos seus materiais enviados à IA">
                        {m.sources.map((s) => (
                          <li key={`${s.materialId}-${s.section}`}>
                            <Link
                              href={`/materiais/${s.materialId}${s.section ? `#s-${s.section}` : ""}`}
                              className="inline-flex min-h-10 items-center gap-1 text-primary hover:underline"
                            >
                              <BookOpen className="size-4" aria-hidden />
                              {s.title}
                              {s.section ? `, seção ${s.section}` : ""}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div>
                      <Button type="button" variant="ghost" onClick={() => save(m)} disabled={m.saved || saving === m.id} aria-busy={saving === m.id}>
                        {saving === m.id ? <Loader2 className="animate-spin" aria-hidden /> : m.saved ? <BookmarkCheck aria-hidden /> : <BookmarkPlus aria-hidden />}
                        {m.saved ? "Dúvida salva" : "Salvar dúvida"}
                      </Button>
                    </div>
                  </li>
                ),
              )}
              {pending && (
                <li role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Pensando…
                </li>
              )}
            </ol>
            {error && !pending && (
              <p className="mt-4 flex items-start gap-2 text-sm text-destructive" role="alert">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
              </p>
            )}
            <div ref={bottom} />
          </div>

          <div className="grid gap-3 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="Perguntas prontas">
              {suggestions.map((s) => (
                <li key={s.text} className="shrink-0">
                  <Button type="button" variant="outline" className="h-auto min-h-10 whitespace-nowrap" disabled={pending} onClick={() => send(s.text, s.reveal)}>
                    {s.text}
                  </Button>
                </li>
              ))}
            </ul>
            <form
              className="flex items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                send(text);
              }}
            >
              <label htmlFor={`${id}-message`} className="sr-only">
                Sua pergunta
              </label>
              <Textarea
                id={`${id}-message`}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    send(text);
                  }
                }}
                maxLength={MAX_DOUBT_MESSAGE}
                rows={2}
                placeholder="Escreva sua dúvida…"
                disabled={pending}
                className="max-h-40 min-h-12 flex-1 resize-none"
              />
              <Button type="submit" size="icon" disabled={pending || !text.trim()} aria-label="Enviar">
                {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
              </Button>
            </form>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
