# Autenticação

## O que cobre

Entrar e sair, criar conta com confirmação por e-mail, recuperar a senha e todos os links que chegam por e-mail.
Supabase Auth com e-mail e senha; a sessão vive em cookies (`@supabase/ssr`).

| Fluxo | Página |
|---|---|
| Criar conta | [sign_up.md](sign_up.md) |
| Entrar | [sign_in.md](sign_in.md) |
| Recuperar a senha | [password_recovery.md](password_recovery.md) |
| Links de e-mail (`/auth/confirm` e modelos) | [email_links.md](email_links.md) |
| Sessão, proteção de rotas e sair | [session.md](session.md) |

O que acontece depois do login (perfil, troca de senha, exclusão) está em [../account/](../account/README.md).

## Rotas

| Rota | Acesso | O que é |
|---|---|---|
| `/` | só deslogado (logado vai para `/inicio`) | apresentação do site |
| `/entrar` | só deslogado | login |
| `/cadastrar` | só deslogado | cadastro |
| `/recuperar-senha` | público | pede o link de nova senha |
| `/redefinir-senha` | logado (sessão de recuperação) | define a senha nova |
| `/auth/confirm` | público | destino de todos os links de e-mail |

Rota que não está em [src/lib/auth/routes.ts](../../../src/lib/auth/routes.ts) é **privada por padrão**.

## Regras gerais

- Formulários: Server Action + `useActionState`, validação zod no servidor, retorno `FormState`
  ([src/lib/auth/schemas.ts](../../../src/lib/auth/schemas.ts)).
- Erros do Supabase viram mensagens em português por código em
  [src/lib/auth/errors.ts](../../../src/lib/auth/errors.ts); código desconhecido mostra a mensagem genérica.
- Nenhuma resposta revela se um e-mail tem conta (recuperação responde igual nos dois casos).
- `?next=` sempre passa por `safeNextPath()`.
- Configuração do Auth (Site URL, Redirect URLs, modelos de e-mail) é código:
  [../../setup/supabase.md](../../setup/supabase.md#configuração-do-auth-como-código).

## Dados

Nenhuma tabela própria: usa `auth.users` do Supabase. O perfil público (`profiles`) é criado por gatilho no cadastro e
está documentado em [../account/](../account/README.md#dados).

## Arquivos principais

- [src/lib/auth/](../../../src/lib/auth/): `actions.ts`, `session.ts`, `routes.ts`, `schemas.ts`, `errors.ts`.
- [src/app/(auth)/](../../../src/app/%28auth%29/): telas, com `layout.tsx` e `auth-card.tsx` em comum.
- [src/app/auth/confirm/route.ts](../../../src/app/auth/confirm/route.ts), [src/proxy.ts](../../../src/proxy.ts),
  [src/lib/supabase/proxy.ts](../../../src/lib/supabase/proxy.ts).
- [supabase/templates/](../../../supabase/templates/) e [scripts/supabase-auth.mjs](../../../scripts/supabase-auth.mjs).

## Testes

- `src/lib/auth/routes.test.ts` (rotas públicas, `safeNextPath`) e `src/lib/auth/schemas.test.ts` (validações).
- Fluxos completos conferidos por prints (skill `conferir-telas`) e, em produção, com `generateLink` do admin.

## Limitações

- E-mail sai pelo Gmail SMTP e pode cair no spam
  ([../../decisions/0003-email-gmail-smtp.md](../../decisions/0003-email-gmail-smtp.md)).
