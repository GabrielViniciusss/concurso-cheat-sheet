# Recuperar a senha

## O que faz

Quem esqueceu a senha recebe um link por e-mail e cria uma nova.

## Onde

- `/recuperar-senha` ([page.tsx](../../../src/app/%28auth%29/recuperar-senha/page.tsx)), action
  `requestPasswordReset`.
- `/redefinir-senha` ([page.tsx](../../../src/app/%28auth%29/redefinir-senha/page.tsx)), action `setNewPassword`.
- Ambas em [src/lib/auth/actions.ts](../../../src/lib/auth/actions.ts).

## Fluxo

1. A pessoa informa o e-mail. `resetPasswordForEmail` envia "Crie uma nova senha".
2. A resposta é sempre a mesma ("Se existir uma conta com esse e-mail…"), exista a conta ou não. Só limite de envio
   (`over_*`) aparece como erro.
3. O link `type=recovery` passa por `/auth/confirm`, que abre uma sessão de recuperação e leva a `/redefinir-senha`
   ([email_links.md](email_links.md)).
4. `updateUser({ password })` → `/inicio?aviso=senha-alterada` (toast "Senha alterada.").

## Regras e detalhes

- `/redefinir-senha` é privada: sem a sessão do link, o proxy manda para `/entrar`.
- Nova senha com confirmação (`newPasswordSchema`), mesma regra de tamanho do cadastro; igual à atual dá
  "A nova senha precisa ser diferente da atual."
- Troca de senha **logado** é outro fluxo: [../account/change_password.md](../account/change_password.md).

## Testes

Conferido em produção com `generateLink` (recovery → "Criar nova senha").
