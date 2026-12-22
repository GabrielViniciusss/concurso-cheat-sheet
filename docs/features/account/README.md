# Conta

## O que cobre

Tudo o que a pessoa logada faz com a própria conta em `/conta`, e o papel de administrador.

| Fluxo | Página |
|---|---|
| Perfil (nome e fuso horário) | [profile.md](profile.md) |
| Trocar a senha | [change_password.md](change_password.md) |
| Excluir a conta | [delete_account.md](delete_account.md) |
| Papel de administrador | [admin_role.md](admin_role.md) |

Entrar, cadastro e recuperação de senha estão em [../auth/](../auth/README.md).

## Rotas

| Rota | Acesso | O que é |
|---|---|---|
| `/conta` | logado | perfil, uso de IA no mês, ranking de questões (sair/voltar), "Administração" (só admin: links para `/admin/moderacao` e `/radar/pedidos`), senha e exclusão, em cartões |
| `/inicio` | logado | página inicial (hoje: saudação pelo fuso e estado vazio) |

## Dados

- `public.profiles`: `id` (= `auth.users.id`, `on delete cascade`), `display_name` (1–60), `timezone` (padrão
  `America/Recife`), `role` (`app_role`: `user`/`admin`), `created_at`, `updated_at` (gatilho `set_updated_at`).
  Criada pelo gatilho `on_auth_user_created` a partir de `raw_user_meta_data.display_name`. `ranking_opt_out`
  tira a pessoa do ranking de questões ([../questions/ranking.md](../questions/ranking.md)).
- `public.is_admin()`: o usuário atual é admin (security definer).
- `public.display_names(uuid[])`: só `id` e `display_name` de outras contas (fórum, materiais compartilhados).
- `public.tables_without_rls()`: auditoria, só `service_role`.

Migrations: `supabase/migrations/20261221000000_base_profiles.sql`, `…000100_backfill_profiles.sql`,
`…000200_service_role_grants.sql`.

## Regras gerais

- O usuário lê e edita só o próprio perfil, e só `display_name` e `timezone` (grant por coluna). `role` nunca muda
  pelo app.
- `anon` não lê nada. O e-mail nunca sai de `auth.users`.
- **Uso de IA** (cartão em `/conta`, só com IA configurada): barra com a porcentagem da cota do mês ("Você usou X% da
  cota deste mês (… de … tokens). Renova em 1º de …") e aviso quando o teto do site foi atingido. Dados em
  `ai_usage` ([../ai/README.md](../ai/README.md)).
- Toda action de `/conta` começa por `requireUser()`.

## Arquivos principais

- [src/app/(app)/conta/](../../../src/app/%28app%29/conta/): `page.tsx`, `forms.tsx`, `actions.ts`.
- [src/lib/auth/schemas.ts](../../../src/lib/auth/schemas.ts): `profileSchema`, `changePasswordSchema`,
  `deleteAccountSchema`.
- [src/lib/timezones.ts](../../../src/lib/timezones.ts), [src/lib/account/delete-user-data.ts](../../../src/lib/account/delete-user-data.ts).

## Testes

`tests/integration/rls-profiles.test.ts`: duas contas reais; leitura e edição só do próprio perfil, coluna `role`
bloqueada, `display_names`, `is_admin`, exclusão em cascata, todas as tabelas com RLS.
