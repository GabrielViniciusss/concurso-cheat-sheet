"use client";

import { useActionState } from "react";
import { CircleAlert, Loader2, PenLine, Sparkles } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { AiState } from "@/app/(app)/concursos/[id]/discursiva/actions";

function AiButton({
  action,
  label,
  wait,
  icon,
  variant = "default",
}: {
  action: () => Promise<AiState>;
  label: string;
  wait: string;
  icon: "correct" | "rewrite";
  variant?: "default" | "outline";
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const Icon = icon === "correct" ? Sparkles : PenLine;
  return (
    <form action={formAction} className="grid gap-2">
      <Button type="submit" variant={variant} disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Icon aria-hidden />} {label}
      </Button>
      {pending && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> {wait}
        </p>
      )}
      {state.error && !pending && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
    </form>
  );
}

export function CorrectButton({ action, again }: { action: () => Promise<AiState>; again: boolean }) {
  return (
    <AiButton
      action={action}
      icon="correct"
      variant={again ? "outline" : "default"}
      label={again ? "Corrigir de novo" : "Corrigir com IA"}
      wait="A IA está lendo o texto e aplicando o espelho, critério por critério. Pode levar até 4 minutos; não feche a página."
    />
  );
}

export function RewriteButton({ action }: { action: () => Promise<AiState> }) {
  return (
    <AiButton
      action={action}
      icon="rewrite"
      variant="outline"
      label="Ver versão reescrita"
      wait="A IA está reescrevendo o seu texto com as melhorias. Pode levar até 4 minutos; não feche a página."
    />
  );
}
