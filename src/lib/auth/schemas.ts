import { z } from "zod";
import { isValidTimezone } from "@/lib/timezones";

const email = z.string().trim().toLowerCase().pipe(z.email({ error: "Informe um e-mail válido." }));
const password = z
  .string()
  .min(8, { error: "A senha precisa ter pelo menos 8 caracteres." })
  .max(72, { error: "A senha pode ter no máximo 72 caracteres." });
const displayName = z
  .string()
  .trim()
  .min(1, { error: "Informe como quer ser chamado." })
  .max(60, { error: "Use no máximo 60 caracteres." });

export const signInSchema = z.object({
  email,
  password: z.string().min(1, { error: "Informe a senha." }),
});

export const signUpSchema = z
  .object({ displayName, email, password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    error: "As senhas não conferem.",
    path: ["confirm"],
  });

export const emailOnlySchema = z.object({ email });

export const newPasswordSchema = z
  .object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    error: "As senhas não conferem.",
    path: ["confirm"],
  });

export const changePasswordSchema = z
  .object({ current: z.string().min(1, { error: "Informe a senha atual." }), password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    error: "As senhas não conferem.",
    path: ["confirm"],
  });

export const profileSchema = z.object({
  displayName,
  timezone: z.string().refine(isValidTimezone, { error: "Fuso horário inválido." }),
});

export const DELETE_CONFIRMATION_WORD = "EXCLUIR";

export const deleteAccountSchema = z.object({
  confirmation: z.literal(DELETE_CONFIRMATION_WORD, {
    error: `Digite ${DELETE_CONFIRMATION_WORD} para confirmar.`,
  }),
  password: z.string().min(1, { error: "Informe sua senha." }),
});

export type FormState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  // Non-secret fields echoed back so a failed submit doesn't wipe what was typed.
  values?: Record<string, string>;
};

export function keepValues(formData: FormData, names: string[]): Record<string, string> {
  return Object.fromEntries(names.map((name) => [name, String(formData.get(name) ?? "")]));
}

export function fieldErrorsOf(error: z.ZodError): FormState["fieldErrors"] {
  return z.flattenError(error).fieldErrors as FormState["fieldErrors"];
}
