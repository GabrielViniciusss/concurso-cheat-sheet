"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import { setNewPassword } from "@/lib/auth/actions";
import type { FormState } from "@/lib/auth/schemas";
import { AuthCard } from "../auth-card";

export default function ResetPasswordPage() {
  const [state, action] = useActionState<FormState, FormData>(setNewPassword, {});

  return (
    <AuthCard title="Criar nova senha" description="Escolha a senha que vai usar daqui em diante.">
      <form action={action} className="grid gap-4" noValidate>
        <FormMessage state={state} />
        <Field
          label="Nova senha"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          hint="Pelo menos 8 caracteres."
          errors={state.fieldErrors?.password}
        />
        <Field
          label="Repita a nova senha"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          errors={state.fieldErrors?.confirm}
        />
        <SubmitButton className="w-full" pendingText="Salvando…">
          Salvar senha
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
