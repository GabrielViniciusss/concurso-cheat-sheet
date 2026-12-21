# Perfil

## O que faz

Muda o nome de exibição e o fuso horário. O fuso decide o que é "hoje" (saudação, e depois cronograma e "Hoje").

## Onde

Cartão "Perfil" em `/conta` (`ProfileForm` em [forms.tsx](../../../src/app/%28app%29/conta/forms.tsx)), action
`updateProfile` em [actions.ts](../../../src/app/%28app%29/conta/actions.ts).

## Fluxo

1. `profileSchema` valida nome (1–60) e fuso (`isValidTimezone`; a lista oferece os fusos do Brasil).
2. `update` em `profiles` com o cliente do usuário (RLS + grant por coluna).
3. `revalidatePath("/", "layout")` para o menu e a saudação mostrarem o nome novo; toast "Perfil atualizado.".
