# Referências

Links que este projeto usa de verdade, com o que importa de cada um. Atualize ao conferir um limite ou descobrir
uma página útil (com a data da conferência).

## Projeto

| | |
|---|---|
| Repositório | https://github.com/GabrielViniciusss/concurso-cheat-sheet |
| Painel do Supabase | https://supabase.com/dashboard/project/vhkvmtpuokqbwjxxiueu (região `sa-east-1`) |
| Vercel | importar o repositório em https://vercel.com/new — projeto `concursos-cheatsheet`, https://concursos-cheatsheet.vercel.app ([setup/vercel.md](setup/vercel.md)) |
| Especificação | [spec/prompt.md](spec/prompt.md) |

## Next.js (16.5)

- Documentação da versão instalada: `node_modules/next/dist/docs/` (mais confiável que a web para esta versão).
- Autenticação com Cache Components: `node_modules/next/dist/docs/app/guides/authentication-with-cache-components.md`.
- Proxy (antigo middleware): `node_modules/next/dist/docs/app/getting-started/proxy.md`.
- `io()` e o erro de `Date.now()` no prerender: `node_modules/next/dist/docs/app/api-reference/functions/io.md`,
  `node_modules/next/dist/docs/messages/blocking-prerender-current-time.md`.

## Supabase

- SSR com Next.js: https://supabase.com/docs/guides/auth/server-side/nextjs
- SMTP próprio e limites do e-mail embutido: https://supabase.com/docs/guides/auth/auth-smtp
  — conferido em 2026-12-20: sem SMTP próprio, só envia para membros da equipe do projeto, 2 e-mails/hora; com SMTP
  próprio, 30/hora (ajustável em Authentication → Rate Limits).
- Planos e limites: https://supabase.com/pricing — conferido em 2026-12-20, plano Free: banco 500 MB, Storage 1 GB,
  upload de até 50 MB por arquivo, 50 mil usuários ativos/mês, 5 GB de egress, 2 projetos ativos, **pausa após
  1 semana sem uso**.
- Modelos de e-mail: o painel em Authentication → Emails → Templates; os textos ficam em
  [supabase/templates/](../supabase/templates/).

## Anthropic (Claude)

- Créditos de API dos planos Max/Ultra/Team: https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers
  — conferido em 2026-12-20: Team dá US$ 20 por assento Standard e US$ 100 por Premium, somados até US$ 500/mês;
  só o Primary Owner/Owner do Team liga os créditos a uma organização do Console (ligação permanente); Pro não tem.
- Créditos pré-pagos: https://support.claude.com/en/articles/8977456-api-credits
- Console (chaves, workspaces, limite de gasto): https://platform.claude.com
- Para código: skill `claude-api` (modelos, parâmetros e preços atuais).

## Fontes de dados de concursos (etapa 7)

- Servidor MCP público da PCI Concursos: `https://mcp.pciconcursos.com.br/mcp` (consulta, sem login, beta). Ler os
  schemas reais e os termos de uso antes de programar.

## Design

- shadcn/ui (preset `radix-nova`, tema reescrito): https://ui.shadcn.com
- Fontes: Figtree (interface), Fraunces (títulos), JetBrains Mono (código), via `next/font/google`.
