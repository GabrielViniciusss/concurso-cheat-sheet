# Conta e login

## O que faz

Cadastro aberto com nome de exibição, confirmação por e-mail, login, recuperação de senha, troca de senha, perfil
(nome e fuso horário) e exclusão da conta com todos os dados privados. Papel `user` ou `admin`.

## Rotas

| Rota | Acesso | O que é |
|---|---|---|
| `/` | só deslogado (logado vai para `/inicio`) | apresentação do site |
| `/entrar` | só deslogado | login; aceita `?next=` e `?erro=link-invalido` |
| `/cadastrar` | só deslogado | cadastro |
| `/recuperar-senha` | público | pede o link de nova senha |
| `/auth/confirm` | público | destino de todos os links de e-mail (`token_hash` + `type` + `next`) |
| `/redefinir-senha` | logado (sessão de recuperação) | define a senha nova |
| `/inicio` | logado | página inicial (hoje: estado vazio) |
| `/conta` | logado | perfil, senha, exclusão da conta |

O controle fica em [src/lib/auth/routes.ts](../../src/lib/auth/routes.ts) (`PUBLIC_PATHS`, `GUEST_ONLY_PATHS`) e é
aplicado pelo [src/proxy.ts](../../src/proxy.ts). Rota nova é privada por padrão.

## Fluxos

- **Cadastro:** nome, e-mail, senha e confirmação da senha (o formulário avisa antes que vai chegar um e-mail de
  confirmação) → `signUp` com `display_name` nos metadados → redireciona para `/entrar?aviso=confirme-email`, que
  mostra "Conta criada! Falta confirmar o e-mail" → e-mail "Confirme seu e-mail" → link `/auth/confirm?type=email` →
  `verifyOtp` cria a sessão → `/inicio`. Se a confirmação estiver desligada no Supabase, entra direto.
- **Recuperação:** `resetPasswordForEmail` (resposta igual exista ou não a conta) → link `type=recovery` →
  `/redefinir-senha` → `updateUser({ password })` → `/inicio?aviso=senha-alterada`.
- **Troca de senha logado:** confere a senha atual com um cliente sem cookies (não mexe na sessão) e depois
  `updateUser`.
- **Exclusão:** pede a palavra `EXCLUIR` e a senha → apaga os arquivos dos buckets privados → `auth.admin.deleteUser`
  (as tabelas privadas caem por `on delete cascade`) → `/?aviso=conta-excluida`.
- **Sair:** Server Action `signOut` no menu do usuário.

Todo campo de senha tem o botão "Mostrar/Ocultar senha" (`Field` com `type="password"`). Quando o envio volta com
erro, nome e e-mail continuam preenchidos (`FormState.values`; o React 19 limpa o formulário depois da action).

Os links de e-mail usam `token_hash` (não `ConfirmationURL`), por isso funcionam mesmo abrindo o e-mail em outro
aparelho. Exigem os modelos de [supabase/templates/](../../supabase/templates/) colados no painel
(ver [../setup/supabase.md](../setup/supabase.md)).

## Dados

- `public.profiles`: `id` (= `auth.users.id`, cascade), `display_name` (1–60), `timezone` (padrão
  `America/Recife`), `role` (`app_role`: `user`/`admin`), datas. Criada pelo gatilho `on_auth_user_created`.
- `public.is_admin()`: o usuário atual é admin.
- `public.display_names(uuid[])`: só `id` e `display_name` de outras contas, para fórum e materiais compartilhados.
- `public.tables_without_rls()`: auditoria, só `service_role`.

Migrations: `supabase/migrations/20261221000000_base_profiles.sql` e seguintes.

## Regras e permissões

- O usuário lê e edita só o próprio perfil, e só `display_name` e `timezone` (grant por coluna). `role` muda só por
  `npm run admin:grant`.
- `anon` não lê nada. O e-mail nunca sai de `auth.users`.
- Sessão verificada no servidor com `getClaims()` em `getCurrentUser()`; toda Server Action chama `requireUser()`.
- `?next=` passa por `safeNextPath()` (evita redirecionamento para outro site).

## Arquivos principais

- [src/lib/auth/](../../src/lib/auth/): `actions.ts` (login, cadastro, senha, sair), `session.ts`, `routes.ts`,
  `schemas.ts`, `errors.ts` (mensagens em português por código do Supabase).
- [src/app/(auth)/](../../src/app/%28auth%29/): telas de entrar, cadastrar, recuperar e redefinir a senha.
- [src/app/(app)/conta/](../../src/app/%28app%29/conta/): tela e actions da conta.
- [src/app/auth/confirm/route.ts](../../src/app/auth/confirm/route.ts).
- [src/lib/account/delete-user-data.ts](../../src/lib/account/delete-user-data.ts): `PRIVATE_BUCKETS`.

## Testes

- `src/lib/auth/routes.test.ts`, `src/lib/auth/schemas.test.ts` (unitários).
- `tests/integration/rls-profiles.test.ts`: duas contas reais; RLS, grants, admin, exclusão em cascata.

## Limitações conhecidas

- E-mail sai por Gmail SMTP e pode cair no spam (ver [../decisions/0003-email-gmail-smtp.md](../decisions/0003-email-gmail-smtp.md)).
- "Publicações no fórum ficam anônimas" ao excluir a conta: promessa da tela de exclusão; o fórum (etapa 8) precisa
  usar `on delete set null` no autor.
