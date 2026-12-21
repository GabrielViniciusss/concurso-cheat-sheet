# 0005 — Migrations direto no banco hospedado

**Contexto.** O plano gratuito tem um projeto só para o uso real. Supabase local exige Docker, e a máquina de
desenvolvimento é WSL.

**Decisão.** Sem Supabase local. Migrations versionadas em `supabase/migrations/` e aplicadas no projeto hospedado
por `scripts/supabase-db.mjs`; testes de integração rodam contra ele com contas temporárias `@example.com`.

**Por quê.** Menos peças, e o teste de RLS roda no banco de verdade (foi assim que se descobriu a falta de
privilégios padrão).

**Alternativas descartadas.** Supabase local com Docker; um segundo projeto só para testes (limite de 2 projetos
ativos no plano Free).

**Consequências.** Migration que apaga ou altera dado existente pede confirmação explícita do dono antes. Testes
precisam limpar o que criam.
