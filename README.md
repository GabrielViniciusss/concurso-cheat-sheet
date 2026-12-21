# Concursos Cheatsheet

Plataforma de estudos para concursos: cada pessoa cria uma conta, cadastra os concursos que vai fazer e organiza ali
edital, materiais, cronograma, questões, simulados e discursiva, com uma IA que propõe e o usuário aprova.

- Especificação: [docs/prompt.md](docs/prompt.md) · Situação das etapas: [docs/status.md](docs/status.md)
- Guia para agentes de IA: [CLAUDE.md](CLAUDE.md) · Links e limites: [references.md](references.md)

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
| `ANTHROPIC_API_KEY` | Console da Anthropic → API Keys (etapa 5) | sim, quando existir |

`.env.local` nunca vai para o git. Sem `ANTHROPIC_API_KEY`, o site funciona sem IA.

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

## Configuração do Supabase (uma vez)

1. **SMTP próprio** (Authentication → Emails → SMTP Settings). Sem ele, o Supabase só envia e-mail para membros da
   equipe do projeto, 2 por hora. Hoje: Gmail com senha de app (`smtp.gmail.com`, porta 465).
2. **Endereços** (Authentication → URL Configuration): Site URL = domínio publicado; Redirect URLs =
   `http://localhost:3100/**` e `https://<domínio>/**`.
3. **Modelos de e-mail** (Authentication → Emails → Templates): cole o conteúdo de cada arquivo de
   [supabase/templates/](supabase/templates/). Eles levam ao `/auth/confirm` do site, que é o que faz o login por
   cookie funcionar.

   | Modelo no painel | Arquivo | Assunto |
   |---|---|---|
   | Confirm signup | `confirmacao.html` | Confirme seu e-mail |
   | Invite user | `convite.html` | Você foi convidado para o Concursos Cheatsheet |
   | Reset password | `recuperacao.html` | Crie uma nova senha |
   | Change email address | `troca-email.html` | Confirme o novo e-mail |
   | Magic link | `link-magico.html` | Seu link de acesso |

## Publicação (Vercel)

1. Em https://vercel.com/new, importe este repositório (framework detectado: Next.js).
2. Antes do primeiro deploy, cadastre as variáveis marcadas "sim" na tabela acima.
3. Cada push na `main` publica. Depois do primeiro deploy, coloque o domínio no Supabase (passo 2 acima) e em
   `NEXT_PUBLIC_SITE_URL`.

## Limites dos planos gratuitos

- **Supabase Free** (conferido em 2026-12-20): banco 500 MB, Storage 1 GB, upload de até 50 MB por arquivo,
  5 GB de tráfego/mês, 2 projetos. **O projeto pausa depois de 1 semana sem uso**; reative no painel.
  E-mail: 30/hora com SMTP próprio. PDFs vão direto do navegador para o Storage para não passar pela Vercel.
- **Vercel Hobby:** uso pessoal e não comercial; funções com tempo de execução limitado. Por isso as tarefas longas
  de IA são divididas em etapas salvas no banco.
- **Gmail SMTP:** cerca de 500 e-mails por dia; os primeiros podem cair no spam.
- **API da Anthropic:** cobrada por uso (créditos). O site terá cota mensal por usuário e teto global.
