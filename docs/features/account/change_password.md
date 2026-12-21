# Trocar a senha

## O que faz

Logado, troca a senha informando a atual.

## Onde

Cartão "Senha" em `/conta` (`PasswordForm`), action `changePassword` em
[actions.ts](../../../src/app/%28app%29/conta/actions.ts).

## Fluxo

1. `changePasswordSchema`: senha atual, nova (≥ 8) e confirmação.
2. Confere a senha atual com um cliente **sem cookies** (`passwordMatches`), para não mexer na sessão do navegador.
   Errada: "Senha atual incorreta." no campo.
3. `updateUser({ password })`; sucesso: "Senha alterada.".

Esqueceu a senha atual? É o fluxo de [../auth/password_recovery.md](../auth/password_recovery.md).
