"use client";

import Link from "next/link";
import { useActionState } from "react";
import { MailCheck } from "lucide-react";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import { signUp } from "@/lib/auth/actions";
import type { FormState } from "@/lib/auth/schemas";
import { AuthCard } from "../auth-card";

export default function SignUpPage() {
  const [state, action] = useActionState<FormState, FormData>(signUp, {});

  return (
    <AuthCard
      title="Criar conta"
      description="Cadastre seus concursos e organize o estudo num lugar só."
      footer={
        <>
          Já tem conta?{" "}
          <Link href="/entrar" className="font-medium text-primary underline-offset-4 hover:underline">
            Entrar
          </Link>
        </>
      }
    >
      <form action={action} className="grid gap-4" noValidate>
        <FormMessage state={state} />
        <Field
          label="Como quer ser chamado"
          name="displayName"
          autoComplete="nickname"
          required
          maxLength={60}
          defaultValue={state.values?.displayName}
          hint="Aparece para outras pessoas no fórum. Seu e-mail nunca aparece."
          errors={state.fieldErrors?.displayName}
        />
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
        <Field
          label="Senha"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          hint="Pelo menos 8 caracteres."
          errors={state.fieldErrors?.password}
        />
        <Field
          label="Confirme a senha"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          errors={state.fieldErrors?.confirm}
        />
        <p className="flex gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">
          <MailCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          Depois de criar, enviamos um e-mail para você confirmar a conta. Só dá para entrar depois de confirmar.
        </p>
        <SubmitButton className="w-full" pendingText="Criando conta…">
          Criar conta
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
