# Concursos Cheatsheet

Plataforma de estudos para concursos: cada pessoa cria uma conta, cadastra os concursos que vai fazer e organiza ali
edital, materiais, cronograma, questões, simulados e discursiva, com uma IA que propõe e o usuário aprova.

No ar: https://concursos-cheatsheet.vercel.app

- Documentação: [docs/](docs/README.md) — situação das etapas em [docs/status.md](docs/status.md), especificação em
  [docs/spec/](docs/spec/), funcionalidades, configuração e decisões nas outras pastas.
- Guia para agentes de IA: [CLAUDE.md](CLAUDE.md).

Stack: Next.js 16 (App Router, TypeScript) na Vercel, Supabase (Postgres, Auth, Storage) com RLS, Tailwind 4 +
shadcn/ui, API da Anthropic só no servidor.

## Rodar na sua máquina

Requisitos: Node 22 ou mais novo.

```bash
npm install
cp .env.example .env.local   # preencha (próxima seção)
npm run dev                  # http://localhost:3100
```

## Variáveis de ambiente

| Variável | Onde pegar | Vercel? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API Keys → Project URL (sem `/rest/v1`) | sim |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | mesma tela, chave `sb_publishable_…` | sim |
| `SUPABASE_SECRET_KEY` | mesma tela, chave `sb_secret_…` (só servidor) | sim |
| `NEXT_PUBLIC_SITE_URL` | endereço público do site | sim (domínio da Vercel) |
| `SUPABASE_DB_PASSWORD` | senha do banco, definida ao criar o projeto | não (só migrations e testes) |
| `SUPABASE_DB_POOLER_HOST` | Supabase → Connect → Session pooler | não |
| `AI_PROVIDER` | `gemini` (provisório, ver `docs/setup/gemini.md`) ou `anthropic` | sim, na etapa 5 |
| `GEMINI_API_KEY` | Google AI Studio → Get API key (provisório, etapa 5) | sim, quando existir |
| `AI_MODEL_HEAVY` / `AI_MODEL_LIGHT` | modelos de tarefas pesadas e leves (`docs/setup/gemini.md`) | sim, na etapa 5 |
| `AI_USER_MONTHLY_TOKENS` / `AI_GLOBAL_MONTHLY_TOKENS` | cota de IA por pessoa e teto do site, tokens por mês (padrão 2 e 20 milhões) | não |
| `ANTHROPIC_API_KEY` | Console da Anthropic → API Keys (destino final da IA) | quando existir |
| `CRON_SECRET` | valor aleatório (`openssl rand -hex 32`), protege as tarefas agendadas | só na Vercel |
| `SUPABASE_ACCESS_TOKEN` | token pessoal do Supabase, para `scripts/supabase-auth.mjs` | nunca |

`.env.local` nunca vai para o git. Sem chave de IA, o site funciona sem IA.

## Banco de dados

As migrations ficam em `supabase/migrations/` e são aplicadas no projeto hospedado:

```bash
npm run db:push     # aplica as migrations pendentes
npm run db:types    # regenera os tipos TypeScript do banco
```

Toda tabela tem RLS e permissões explícitas (este projeto não concede permissões padrão). Para tornar sua conta
administradora depois de criá-la no site: `npm run admin:grant -- seu@email.com`.

## Testes

```bash
npm test                   # unitários
npm run test:integration   # permissões com duas contas reais (cria e apaga contas @example.com)
npm run typecheck && npm run lint && npm run build
node scripts/screenshots.mjs --dark   # prints em 390 px e 1280 px (servidor local rodando)
```

## Configuração dos serviços

Passo a passo em [docs/setup/](docs/setup/README.md): [Supabase](docs/setup/supabase.md) (SMTP, URLs, modelos de
e-mail, migrations), [Vercel](docs/setup/vercel.md), [Anthropic](docs/setup/anthropic.md) e
[ambiente local](docs/setup/ambiente-local.md).

## Publicação (Vercel)

Projeto `concursos-cheatsheet`, ligado a este repositório: cada push na `main` publica em
https://concursos-cheatsheet.vercel.app. Variáveis marcadas "sim" na tabela acima precisam estar na Vercel antes do
deploy que as usa. Detalhes em [docs/setup/vercel.md](docs/setup/vercel.md).

## Limites dos planos gratuitos

- **Supabase Free** (conferido em 2026-12-20): banco 500 MB, Storage 1 GB, upload de até 50 MB por arquivo,
  5 GB de tráfego/mês, 2 projetos. **O projeto pausa depois de 1 semana sem uso**; reative no painel.
  E-mail: 30/hora com SMTP próprio. PDFs vão direto do navegador para o Storage para não passar pela Vercel.
- **Vercel Hobby:** uso pessoal e não comercial; funções com tempo de execução limitado. Por isso as tarefas longas
  de IA são divididas em etapas salvas no banco.
- **Gmail SMTP:** cerca de 500 e-mails por dia; os primeiros podem cair no spam.
- **API da Anthropic:** cobrada por uso (créditos). O site terá cota mensal por usuário e teto global.
