"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import { requestPasswordReset } from "@/lib/auth/actions";
import type { FormState } from "@/lib/auth/schemas";
import { AuthCard } from "../auth-card";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState<FormState, FormData>(requestPasswordReset, {});

  return (
    <AuthCard
      title="Recuperar senha"
      description="Informe o e-mail da conta. Enviamos um link para você criar uma senha nova."
      footer={
        <Link href="/entrar" className="font-medium text-primary underline-offset-4 hover:underline">
          Voltar para entrar
        </Link>
      }
    >
      {state.success ? (
        <FormMessage state={state} />
      ) : (
        <form action={action} className="grid gap-4" noValidate>
          <FormMessage state={state} />
          <Field
            label="E-mail"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            defaultValue={state.values?.email}
            errors={state.fieldErrors?.email}
          />
          <SubmitButton className="w-full" pendingText="Enviando…">
            Enviar link
          </SubmitButton>
        </form>
      )}
    </AuthCard>
  );
}
