# Vercel

- Projeto `concursos-cheatsheet` no escopo pessoal do dono, ligado ao repositório GitHub
  `GabrielViniciusss/concurso-cheat-sheet`. Criado pela CLI (`vercel link`) em 2026-12-21; `.vercel/` é local e
  ignorado pelo git.
- **Publicação:** todo push na `main` vira deploy de produção; outras branches viram preview.
- Domínio: `https://concursos-cheatsheet.vercel.app`.
- Plano Hobby (uso pessoal, não comercial; funções com tempo limitado).

## Variáveis (produção e preview)

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (sensível),
`NEXT_PUBLIC_SITE_URL` (= domínio), `CRON_SECRET` (sensível, só produção; gerado aleatório, não existe no
`.env.local`). Variável nova precisa entrar aqui **antes** do push que a usa.

Radar (etapa 7), quando houver: `INLABS_EMAIL` e `INLABS_PASSWORD` (sensíveis, conta do Diário Oficial,
[inlabs.md](inlabs.md)); `PCI_AUTHORIZED=on` só depois da autorização por escrito da PCI
([decisão 0011](../decisions/0011-radar-pci-depende-de-autorizacao.md)); `AI_WEB_SEARCH=on` só com IA paga que busca
na web.

Para cadastrar a partir do `.env.local` sem expor o valor, rode a CLI com `--value` lendo do arquivo dentro de um
script (nunca digite o valor na linha de comando visível):

```bash
npx vercel env add NOME production --value "<valor>" --sensitive --force --yes
npx vercel env ls
```

Variáveis `NEXT_PUBLIC_*` entram no bundle no build: mudou, precisa de novo deploy.

## Tarefas agendadas (Vercel Cron)

Definidas em [vercel.json](../../vercel.json). No plano Hobby (conferido na documentação da Vercel em 2026-12-22):
até 100 por projeto, no máximo uma vez por dia (expressão mais frequente falha no deploy) e o horário exato varia
dentro da hora marcada (UTC): `0 14 * * *` roda entre 14:00 e 14:59. A Vercel chama os Cron Jobs de recurso legado,
a ser migrado para "Schedules". A Vercel chama a rota com `Authorization: Bearer $CRON_SECRET`; a rota recusa (401) sem o segredo.
Rotas de cron ficam em `src/app/api/cron/` (prefixo público no proxy, autenticação pelo segredo).

| Rota | Quando (UTC) | O que faz |
|---|---|---|
| `/api/cron/limpar-uploads` | 07:00 | apaga PDFs com mais de 24 h que nenhum material ou concurso usa ([pdf_upload](../features/materials/pdf_upload.md)), tarefas de IA paradas há 30 dias e tópicos aposentados sem ligação ([retification](../features/exams/retification.md)) |
| `/api/cron/radar` | 14:00 (11h em Brasília, depois de o DOU sair às 10h) | sincroniza as fontes do Radar: catálogo, Diário Oficial, PCI ([sync](../features/radar/sync.md)); `maxDuration` 300 s |
| `/api/cron/avisos` | 15:00 (12h em Brasília, depois do Radar) | lembretes de inscrição e prova, concurso novo nos filtros salvos, apaga avisos lidos com mais de 90 dias ([daily_cron](../features/notifications/daily_cron.md)); `maxDuration` 300 s. A janela de "concurso novo" termina às 15:00 UTC: mudou o horário, mude `radarMatchWindow` |

Para rodar na mão: Vercel → projeto → Settings → Cron Jobs → "Run". Para trocar o segredo, gere outro direto no
comando, sem exibir: `openssl rand -hex 32 | tr -d '\n' | npx vercel env add CRON_SECRET production --sensitive --force`.

## Particularidades

- `vercel link` acrescenta `.vercel` e `.env*` ao `.gitignore`. A linha `.env*` anula a exceção do `.env.example`:
  desfaça essa mudança.
- Prefira publicar por push (o build roda do GitHub) a `vercel deploy` local, que envia a pasta da máquina.
- Conferir um deploy: `npx vercel ls concursos-cheatsheet` e `npx vercel inspect <url> --logs`.
