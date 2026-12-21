"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import { signIn } from "@/lib/auth/actions";
import type { FormState } from "@/lib/auth/schemas";
import { AuthCard } from "../auth-card";

const LINK_ERRORS: Record<string, string> = {
  "link-invalido": "Esse link expirou ou já foi usado. Entre com sua senha ou peça um novo link.",
};

export function SignInForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "";
  const linkError = LINK_ERRORS[searchParams.get("erro") ?? ""];
  const [state, action] = useActionState<FormState, FormData>(signIn, linkError ? { error: linkError } : {});

  return (
    <AuthCard
      title="Entrar"
      description="Continue de onde parou."
      footer={
        <>
          Ainda não tem conta?{" "}
          <Link href="/cadastrar" className="font-medium text-primary underline-offset-4 hover:underline">
            Criar conta
          </Link>
        </>
      }
    >
      <form action={action} className="grid gap-4" noValidate>
        <input type="hidden" name="next" value={next} />
        <FormMessage state={state} />
        <Field
          label="E-mail"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          errors={state.fieldErrors?.email}
        />
        <Field
          label="Senha"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          errors={state.fieldErrors?.password}
        />
        <SubmitButton className="w-full" pendingText="Entrando…">
          Entrar
        </SubmitButton>
        <Link
          href="/recuperar-senha"
          className="justify-self-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Esqueci minha senha
        </Link>
      </form>
    </AuthCard>
  );
}
