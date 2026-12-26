---
name: nova-migration
description: Cria e aplica uma migration no Supabase deste projeto (tabela, coluna, função, policy, bucket) com RLS, grants explícitos, tipos regenerados e teste de permissão com duas contas. Use sempre que for mexer no schema do banco.
---

# Nova migration

O banco é o hospedado (não há Supabase local). Uma migration aplicada não se edita: corrija com outra.

## 1. Escrever

Arquivo novo em `supabase/migrations/<AAAAMMDDHHMMSS>_<descricao_em_ingles>.sql`, com timestamp maior que o último.

Para cada **tabela** nova, no mesmo arquivo:

```sql
create table public.x (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade, -- dado privado
  ...
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.x enable row level security;
create trigger x_set_updated_at before update on public.x
  for each row execute function public.set_updated_at();

-- este projeto NÃO dá permissões padrão: sem isto nada funciona
revoke all on table public.x from anon, authenticated;
grant select, insert, update, delete on table public.x to authenticated; -- só o que a tela usa
grant all on table public.x to service_role;

create policy "x: owner reads" on public.x for select to authenticated
  using (user_id = (select auth.uid()));
-- uma policy por operação; admin via (select public.is_admin())
```

Regras:
- Dado **privado** (do usuário) referencia `auth.users` com `on delete cascade`, para a exclusão de conta levar junto.
  Dado **compartilhado** (catálogo, questões, fórum) não cascateia do autor: use `on delete set null` no autor.
- `anon` não lê nada (nada do banco fica aberto sem login).
- Use `(select auth.uid())` e `(select public.is_admin())` nas policies (avaliados uma vez por consulta).
- Função `security definer` sempre com `set search_path = ''` e nomes qualificados (`public.`). Depois de
  `revoke all on function … from public, anon`, dê `grant execute … to authenticated` (se o app chama) **e**
  `to service_role`.
- **Tabela filha de dado privado** (ex.: cronograma → dias → blocos): ponha `user_id default auth.uid()` em cada
  nível, `unique (id, user_id)` no pai e FK composta `(pai_id, user_id) references pai (id, user_id)`. A checagem
  da FK ignora RLS mas compara o `user_id`, então ninguém pendura linha em dado alheio, e as policies ficam só
  `user_id = (select auth.uid())`. Exemplo: `20261222100000_schedules.sql`.
- Colunas que o usuário não pode mudar: dê `grant update (col1, col2)` só nas permitidas, em vez de update na tabela.
- **Bucket privado:** crie o bucket na migration, policies em `storage.objects` pelo prefixo
  `(storage.foldername(name))[1] = (select auth.uid())::text`, e acrescente o bucket em `PRIVATE_BUCKETS`
  (`src/lib/account/delete-user-data.ts`).
- **Coluna com caminho de arquivo** cuja linha libera a leitura do arquivo para outros: restrinja à pasta de quem grava
  com o gatilho `public.paths_in_own_folder('<coluna>', …)` (ver `20261227130000_upload_paths_in_own_folder.sql`),
  senão uma linha própria apontando para o arquivo de outra pessoa abre esse arquivo.

## 2. Aplicar

```bash
node scripts/supabase-db.mjs db push --dry-run   # confere o que vai rodar
node scripts/supabase-db.mjs db push --yes       # aplica no projeto hospedado
npm run db:types                                 # regenera src/lib/supabase/database.types.ts
```

O `--yes` é necessário porque a CLI roda em modo agente. Só aplique se o usuário já autorizou mexer no banco nesta
tarefa; migration que **apaga ou altera dado existente** (drop, update em massa, mudança de tipo) pede confirmação
explícita antes, dizendo o que vai mudar.

## 3. Testar com duas contas

Acrescente casos em `tests/integration/` (veja `rls-profiles.test.ts` e `helpers.ts`): o dono lê e escreve; a outra
conta não lê nem altera; sem sessão não vê nada; o que é compartilhado aparece para as duas. Para arquivos, a outra
conta não baixa nem lista.

```bash
npm run test:integration   # inclui o teste que falha se alguma tabela de public ficar sem RLS
npm run typecheck
```

## 4. Registrar

Atualize a seção "Dados" do `docs/features/<área>/README.md` e, se a migration muda o andamento, `docs/status.md`.
