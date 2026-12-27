# Ambiente local

## Rodar

```bash
npm install
cp .env.example .env.local   # preencher
npm run dev                  # http://localhost:3100
```

Node 22 ou mais novo (a máquina de desenvolvimento usa 24). A porta é **3100** porque a 3000 costuma estar ocupada
por outro projeto nesta máquina; não mate processos que você não iniciou.

## Variáveis de ambiente

| Variável | Para quê | Onde pegar | Vercel |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | cliente Supabase | Supabase → Project Settings → API Keys → Project URL, **sem** `/rest/v1` | sim |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | cliente Supabase (navegador e servidor) | mesma tela, `sb_publishable_…` | sim |
| `SUPABASE_SECRET_KEY` | ações de admin no servidor (ignora RLS) | mesma tela, `sb_secret_…` | sim, sensível |
| `NEXT_PUBLIC_SITE_URL` | origem dos links quando a requisição não traz `Origin` | domínio publicado | sim |
| `SUPABASE_DB_PASSWORD` | migrations e testes de integração | senha definida ao criar o projeto | não |
| `SUPABASE_DB_POOLER_HOST` | idem | Supabase → Connect → Session pooler (padrão no script) | não |
| `SUPABASE_ACCESS_TOKEN` | configuração do Auth pela Management API | https://supabase.com/dashboard/account/tokens (acesso total) | **nunca** |
| `AI_PROVIDER`, `AI_MODEL_HEAVY`, `AI_MODEL_LIGHT` | provedor e modelos da IA (etapa 5) | ver [gemini.md](gemini.md) | sim |
| `GEMINI_API_KEY` | IA provisória (etapa 5) | ver [gemini.md](gemini.md) | sim, sensível |
| `AI_USER_MONTHLY_TOKENS`, `AI_GLOBAL_MONTHLY_TOKENS` | cota de IA (opcional; padrão 2 e 20 milhões de tokens/mês) | — | não |
| `ANTHROPIC_API_KEY` | IA, destino final | ver [anthropic.md](anthropic.md) | sim, sensível |
| `INLABS_EMAIL`, `INLABS_PASSWORD` | fonte Diário Oficial do Radar; sem elas, desligada | conta gratuita em https://inlabs.in.gov.br ([inlabs.md](inlabs.md)) | sim, sensíveis |
| `PCI_AUTHORIZED` | `on` liga a PCI (Radar e busca de provas); só com autorização por escrito ([decisão 0011](../decisions/0011-radar-pci-depende-de-autorizacao.md)) | — | só quando autorizado |
| `AI_WEB_SEARCH` | `on` liga a busca na web da IA (Radar, busca de provas); precisa de plano pago | — | só com plano pago |
| `CRON_SECRET` | autentica as tarefas agendadas ([vercel.md](vercel.md#tarefas-agendadas-vercel-cron)) | gerado aleatório direto na Vercel | só lá, sensível |
| `VERCEL_OIDC_TOKEN` | escrito pela CLI da Vercel ao ligar o projeto; o app não usa | automático | não |

`.env.local` é ignorado pelo git. Para conferir o arquivo sem expor valores, mostre só nomes e tamanhos
(`grep -oE '^[A-Z_]+=' .env.local`). Formato: `NOME=valor`, sem espaço no fim, uma variável por linha; linha solta
sem `=` quebra a CLI do Supabase.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` / `lint` | TypeScript e ESLint |
| `npm test` | Vitest, unitários (`src/**/*.test.ts`) |
| `npm run test:integration` | Vitest contra o Supabase real (`tests/integration/`), cria e apaga contas `@example.com`. `ai-live.test.ts` só chama a IA com `AI_LIVE=1` (e lê o edital com `AI_LIVE_EDITAL=1`) |
| `npm run db:push` / `db:types` | migrations e tipos (ver [supabase.md](supabase.md)) |
| `npm run admin:grant -- email` | torna uma conta administradora |
| `node scripts/supabase-auth.mjs [--apply]` | confere/aplica URLs e modelos de e-mail do Auth |
| `node scripts/screenshots.mjs --dark` | prints 390/1280 px, claro e escuro, com conta temporária |
| `node scripts/smoke.mjs [--width 390] [--dark] [--shots .screenshots]` | teste de ponta a ponta no navegador (fluxos principais, erros de console) com conta temporária; no fim lista os erros do console e toda resposta ≥ 400 como `[passo] /página-mostrada: status método tipo URL`, com o tipo `prefetch` (pedido de prefetch do Next), `rsc` (navegação), `document`, `script`, `fetch`…; a página mostrada é onde o navegador estava, não necessariamente quem pediu (o pedido pode vir de uma página escondida pela Activity); `--dark` usa o tema escuro e põe `-escuro` no nome dos prints; se um passo falha, salva `smoke-<largura>-falha.png` com a página onde parou; precisa do servidor na 3100 (`npm run dev`, ou `npm run build && npx next start -p 3100`, mais rápido e estável). O envio de prova real só roda com os PDFs de `.fixtures/provas/` ([../features/questions/extraction.md](../features/questions/extraction.md)) |
| `node scripts/smoke-ai.mjs [--width 390] [--shots .screenshots]` | fluxos com IA no navegador: lê o edital da PF (`.fixtures/editais/pf25-edital.pdf`, ver [../features/exams/edital_reading.md](../features/exams/edital_reading.md)), cria o concurso, pede um cronograma no chat e aceita, gera um material em "Preparar com IA" e aceita, monta um cronograma com a IA e aceita (o material comum que a conta criou é apagado no fim). Primeira leitura leva minutos; depois vem do cache. Gasta cota |

## Particularidades do WSL

- Sem IPv6: o host direto do banco não conecta; use o pooler (ver [supabase.md](supabase.md)).
- `git push` por HTTPS não tem credencial salva; o `gh` está logado. Para um push sem mudar a configuração global:
  `git -c credential.helper= -c credential.helper='!gh auth git-credential' push`.
- Playwright: o Chromium headless já está instalado em `~/.cache/ms-playwright`.
