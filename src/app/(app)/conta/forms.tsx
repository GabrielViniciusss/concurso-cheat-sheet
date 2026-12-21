"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Field, FormMessage, SubmitButton } from "@/components/forms";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { BRAZIL_TIMEZONES } from "@/lib/timezones";
import { DELETE_CONFIRMATION_WORD, type FormState } from "@/lib/auth/schemas";
import { changePassword, deleteAccount, updateProfile } from "./actions";

function useSuccessToast(state: FormState) {
  useEffect(() => {
    if (state.success) toast.success(state.success);
  }, [state]);
}

export function ProfileForm({ displayName, timezone, email }: { displayName: string; timezone: string; email: string }) {
  const [state, action] = useActionState<FormState, FormData>(updateProfile, {});
  useSuccessToast(state);
  const known = BRAZIL_TIMEZONES.some((tz) => tz.value === timezone);

  return (
    <form action={action} className="grid gap-4">
      <FormMessage state={{ error: state.error }} />
      <Field label="E-mail" name="email-readonly" value={email} readOnly disabled hint="Só você vê." />
      <Field
        label="Nome de exibição"
        name="displayName"
        defaultValue={displayName}
        maxLength={60}
        required
        autoComplete="nickname"
        errors={state.fieldErrors?.displayName}
      />
      <div className="grid gap-1.5">
        <Label htmlFor="field-timezone">Fuso horário</Label>
        <select
          id="field-timezone"
          name="timezone"
          defaultValue={timezone}
          aria-describedby="field-timezone-hint"
          className="h-10 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
        >
          {!known && <option value={timezone}>{timezone}</option>}
          {BRAZIL_TIMEZONES.map((tz) => (
            <option key={tz.value} value={tz.value}>
              {tz.label}
            </option>
          ))}
        </select>
        <p id="field-timezone-hint" className="text-sm text-muted-foreground">
          Define o que é “hoje” no seu cronograma.
        </p>
      </div>
      <SubmitButton className="justify-self-start" pendingText="Salvando…">
        Salvar perfil
      </SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(changePassword, {});
  const formRef = useRef<HTMLFormElement>(null);
  useSuccessToast(state);
  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="grid gap-4">
      <FormMessage state={{ error: state.error }} />
      <Field
        label="Senha atual"
        name="current"
        type="password"
        autoComplete="current-password"
        required
        errors={state.fieldErrors?.current}
      />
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
      <SubmitButton className="justify-self-start" pendingText="Alterando…">
        Alterar senha
      </SubmitButton>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action] = useActionState<FormState, FormData>(deleteAccount, {});
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">Excluir minha conta</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form action={action} className="grid gap-4">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir a conta para sempre?</AlertDialogTitle>
            <AlertDialogDescription>
              Todos os seus dados privados serão apagados. Publicações no fórum, quando existirem, ficam anônimas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <FormMessage state={{ error: state.error }} />
          <Field
            label={`Digite ${DELETE_CONFIRMATION_WORD} para confirmar`}
            name="confirmation"
            autoComplete="off"
            autoCapitalize="characters"
            required
            errors={state.fieldErrors?.confirmation}
          />
          <Field
            label="Sua senha"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            errors={state.fieldErrors?.password}
          />
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancelar</AlertDialogCancel>
            <SubmitButton variant="destructive" pendingText="Excluindo…">
              Excluir conta
            </SubmitButton>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
