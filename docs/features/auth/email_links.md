# Links de e-mail

## O que faz

Todo e-mail do Auth (confirmação, convite, recuperação, troca de e-mail, link mágico) aponta para uma única rota que
valida o token e cria a sessão.

## Onde

- [src/app/auth/confirm/route.ts](../../../src/app/auth/confirm/route.ts) (Route Handler `GET`).
- Modelos em [supabase/templates/](../../../supabase/templates/), aplicados por
  [scripts/supabase-auth.mjs](../../../scripts/supabase-auth.mjs) (nunca pelo painel).

## Fluxo

1. O link tem a forma `{{ .SiteURL }}/auth/confirm?token_hash=…&type=…&next=…`.
2. A rota chama `verifyOtp({ type, token_hash })`, que grava os cookies da sessão.
3. Sucesso: vai para `next` (passado por `safeNextPath`). Sem `next`: `recovery` e `invite` vão para
   `/redefinir-senha`, o resto para `/inicio`.
4. Token inválido, expirado ou já usado: `/entrar?erro=link-invalido`.

| Modelo | Arquivo | `type` |
|---|---|---|
| Confirm signup | `confirmacao.html` | `email` |
| Invite user | `convite.html` | `invite` |
| Reset password | `recuperacao.html` | `recovery` |
| Change email address | `troca-email.html` | `email_change` |
| Magic link | `link-magico.html` | `magiclink` |

## Regras e detalhes

- Usa `token_hash` em vez de `{{ .ConfirmationURL }}`: funciona abrindo o e-mail em outro aparelho ou navegador
  ([../../decisions/0002-login-por-cookie-e-token-hash.md](../../decisions/0002-login-por-cookie-e-token-hash.md)).
- O Site URL do Supabase decide o domínio dos links; as Redirect URLs liberam produção e `localhost:3100`.

## Testes

Conferido em produção com `generateLink`: magiclink → `/inicio` logado, recovery → `/redefinir-senha`, token
inválido → `/entrar?erro=link-invalido`.
