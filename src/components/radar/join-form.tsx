"use client";

import { useActionState } from "react";
import Link from "next/link";
import { FormMessage, SubmitButton } from "@/components/forms";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/auth/schemas";

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  roles: { id: string; name: string; detail: string | null; mine: boolean }[];
};

export function JoinForm({ action, roles }: Props) {
  const [state, formAction] = useActionState(action, {});
  const error = state.fieldErrors?.roleId?.[0];
  return (
    <form action={formAction} className="grid gap-5">
      <fieldset className="grid gap-2" aria-describedby={error ? "role-error" : undefined}>
        <legend className="mb-2 font-medium">Qual cargo você vai fazer?</legend>
        {roles.map((role, index) => (
          <label key={role.id} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 has-checked:border-primary">
            <input type="radio" name="roleId" value={role.id} defaultChecked={roles.length === 1 || index === 0} className="mt-1 size-4 accent-primary" />
            <span className="grid gap-0.5">
              <span className="font-medium">{role.name}</span>
              {role.detail && <span className="text-sm text-muted-foreground">{role.detail}</span>}
              {role.mine && <span className="text-sm text-primary">Já está nos seus concursos</span>}
            </span>
          </label>
        ))}
        {error && (
          <p id="role-error" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </fieldset>
      <FormMessage state={state} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" asChild>
          <Link href="/radar">Voltar ao Radar</Link>
        </Button>
        <SubmitButton pendingText="Adicionando…">Adicionar aos meus concursos</SubmitButton>
      </div>
    </form>
  );
}
