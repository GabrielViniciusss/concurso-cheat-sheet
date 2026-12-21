# Formulários

## O que faz

Padrão único de formulário: Server Action no servidor, `useActionState` no cliente, erros por campo em português.

## Onde

- [src/components/forms.tsx](../../../src/components/forms.tsx): `Field` (rótulo, campo, dica, erros), `FormMessage`
  (erro ou sucesso geral), `SubmitButton` (estado "enviando").
- [src/lib/auth/schemas.ts](../../../src/lib/auth/schemas.ts): `FormState`, `keepValues`, `fieldErrorsOf`.

## Regras e detalhes

- `FormState = { error?, success?, fieldErrors?, values? }`. A action valida com zod 4 e devolve `fieldErrors`
  (`fieldErrorsOf`) ou `error` geral.
- O React 19 limpa o formulário depois de uma action. Para não perder o que a pessoa digitou, a action devolve os
  valores não secretos em `values` (`keepValues(formData, [...])`) e o campo usa `defaultValue={state.values?.x}`.
  Senhas nunca voltam.
- `Field` com `type="password"` ganha sozinho o botão "Mostrar senha"/"Ocultar senha" (`aria-pressed`,
  `aria-controls`, alvo de 44 px).
- Toda action começa por `requireUser()` (menos as de login e cadastro).
