"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Share2, UserRound, X } from "lucide-react";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";

type Share = { id: string; name: string; unshare: () => Promise<void> };

export function ShareMaterial({ action, shares }: { action: (prev: FormState, formData: FormData) => Promise<FormState>; shares: Share[] }) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);

  // Clear the field after a share went through (the neutral message stays).
  useEffect(() => {
    if (state.success) form.current?.reset();
  }, [state]);

  return (
    <div className="contents">
      <Button type="button" variant="outline" aria-expanded={open} aria-controls="compartilhar" onClick={() => setOpen((v) => !v)}>
        <Share2 aria-hidden /> Compartilhar{shares.length ? ` (${shares.length})` : ""}
      </Button>
      {open && (
        <section id="compartilhar" aria-labelledby="compartilhar-titulo" className="order-last grid w-full gap-4 rounded-xl border bg-card p-4">
          <div className="grid gap-1">
            <h2 id="compartilhar-titulo" className="font-sans text-base font-semibold">
              Compartilhar com amigos
            </h2>
            <p className="text-sm text-muted-foreground">
              Quem recebe só lê ou faz a própria cópia; nada do que você mudar depende dela. Você pode parar de compartilhar
              quando quiser.
            </p>
          </div>
          <form ref={form} action={formAction} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <Field
              label="E-mail da conta do amigo"
              name="email"
              type="email"
              autoComplete="off"
              inputMode="email"
              required
              defaultValue={state.values?.email}
              errors={state.fieldErrors?.email}
            />
            <SubmitButton pendingText="Compartilhando…">Compartilhar</SubmitButton>
          </form>
          <FormMessage state={state} />
          {shares.length > 0 ? (
            <div className="grid gap-2">
              <h3 className="text-sm font-medium">Quem pode ler</h3>
              <ul className="divide-y rounded-lg border bg-background">
                {shares.map((share) => (
                  <li key={share.id} className="flex items-center gap-3 px-3 py-1.5">
                    <UserRound className="size-4 text-muted-foreground" aria-hidden />
                    <span className="flex-1">{share.name}</span>
                    <form action={share.unshare}>
                      <SubmitButton variant="ghost" size="sm" className="min-h-10" pendingText="Removendo…" aria-label={`Parar de compartilhar com ${share.name}`}>
                        <X aria-hidden /> Parar de compartilhar
                      </SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Ainda não está compartilhado com ninguém.</p>
          )}
        </section>
      )}
    </div>
  );
}
