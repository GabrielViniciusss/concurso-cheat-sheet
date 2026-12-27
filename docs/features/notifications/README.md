# Avisos

## O que cobre

Os avisos dentro do site (spec §4.10, etapa 8): o sino com a contagem de não lidos, a página `/avisos`, quem cria cada
tipo de aviso (gatilhos do banco ou a rotina diária) e os filtros salvos do Radar que avisam de concurso novo.
E-mail fica de fora por enquanto (spec).

| Fluxo | Página |
|---|---|
| Sino com a contagem e a lista `/avisos` (abrir, marcar todos como lidos, apagar, filtro, paginação) | [bell_and_list.md](bell_and_list.md) |
| Rotina diária: prazo de inscrição, data da prova, concurso novo num filtro salvo, limpeza | [daily_cron.md](daily_cron.md) |
| Filtros salvos do Radar (salvar, aplicar, ligar o aviso, apagar) | [saved_filters.md](saved_filters.md) |

## Rotas

| Rota | O que é |
|---|---|
| `/avisos` | lista, mais novos primeiro (`?mostrar=nao-lidos`, `?pagina=`) |
| `/radar` | os filtros salvos ficam no painel lateral do Radar |
| `/api/cron/avisos` | rotina diária (Vercel Cron, `CRON_SECRET`), 15:00 UTC |

## Dados

Migration `supabase/migrations/20261227100000_forum_sharing_notifications.sql` (feita junto com fórum e
compartilhamento). O tipo `catalog_duplicate` entrou no `check` de `kind` pela migration
`20261228100000_catalog_duplicates.sql`, o `inedita_review` pela `20261228160000_inedita_review_notice.sql` e o `question_proposal` pela
`20261229100200_question_proposals.sql`.

- `notifications`: `user_id`, `kind`, `title` (até 200), `body` (até 1000), `href` (caminho do site, começa com `/`,
  até 500), `dedupe_key` (único por pessoa), `read_at`, `created_at`. A dona lê, marca como lido (só a coluna
  `read_at`) e apaga; **ninguém com login insere**.
- `public.notify(p_user, p_kind, p_title, p_body, p_href, p_dedupe)`: a única porta de entrada. `security definer`,
  executável só pelo `service_role` (no código: `createAdminClient().rpc("notify", …)`) e chamada pelos gatilhos.
  Corta título e corpo nos limites e **ignora em silêncio uma chave de dedupe já enviada àquela pessoa**: rodar de
  novo nunca duplica.
- `radar_saved_filters`: `name` (até 80), `filter` (jsonb com os parâmetros do Radar, até 4000 bytes), `notify`. A
  dona faz tudo; o servidor lê para a rotina diária ([saved_filters.md](saved_filters.md)).

## Tipos de aviso e quem cria

| `kind` | Quando | Quem cria | Link | Chave de dedupe |
|---|---|---|---|---|
| `forum_reply` | alguém responde uma publicação minha no fórum | gatilho `forum_posts_after_insert` | a resposta no fórum | `forum_reply:<post>` |
| `material_shared` | alguém compartilha um material comigo | gatilho `material_shares_notify` | `/materiais/<id>` | `material_shared:<share>` |
| `edital_update` | `exams.edital_version` sobe (retificação publicada, [../exams/retification.md](../exams/retification.md)) | gatilho `exams_notify_edital_update` (texto e link redefinidos na migration `20261228120000`), para cada pessoa com o concurso menos quem publicou a versão (`20261228140000`) | `/concursos/<meu>/edital/versoes#versao-<N>` ("O que mudou") | `edital_update:<exam>:<versão>` |
| `new_prior_exam` | prova anterior publicada no banco | gatilho `prior_exams_notify_published`, para quem tem concurso daquela banca | `/questoes/provas/<id>` | `new_prior_exam:<prova>` |
| `catalog_decision` | admin decide um pedido para o catálogo (ou publica em `/admin/concursos` um concurso com pedido pendente) | gatilho `exam_publication_requests_notify` | `/radar` | `catalog_decision:<pedido>` |
| `catalog_duplicate` | admin avisa que meu concurso privado já está no catálogo ([../exams/publish_and_duplicates.md](../exams/publish_and_duplicates.md)) | action `notifyCatalogDuplicate` (`/admin/concursos`) | `/radar/entrar/<concurso do catálogo>` | `catalog_duplicate:<cópia>:<catálogo>` |
| `inedita_review` | admin aprova, recusa ou revê a recusa de inéditas que eu gerei ([../questions/ineditas.md](../questions/ineditas.md)) | função `set_inedita_review` (também por `review_ineditas`): um aviso por pessoa e revisão ("Sua inédita foi aprovada", "3 inéditas suas foram recusadas", "Sua inédita voltou para a revisão"), não um por questão; o admin que revisa as próprias não é avisado | aprovada em lote: `/questoes?origem=ai`; uma, recusadas ou de volta à fila: `/questoes/<primeira>` | `inedita_review:<estado novo>:<primeira questão>:<momento>` (até `20261229100000` era `inedita_review:<primeira questão>`, e a segunda decisão sobre a mesma inédita sumia) |
| `question_proposal` | admin aceita ou recusa uma questão que eu propus ao banco ([../questions/solving.md](../questions/solving.md#questões-próprias)) | função `review_question_proposal` ("Sua questão entrou no banco" / "Sua questão não entrou no banco"); o admin que revisa a própria não é avisado | `/questoes/<id>` | `question_proposal:<id>:<accepted\|rejected>:<momento>` |
| `registration_deadline` | faltam 3 dias e no último dia de inscrição | rotina diária | `/concursos/<meu>` | `registration_deadline:<meu>:<data>:<dias>` |
| `exam_date` | faltam 7 dias e na véspera da prova | rotina diária | `/concursos/<meu>` | `exam_date:<meu>:<data>:<dias>` |
| `radar_match` | concurso novo no Radar que combina com um filtro salvo com aviso ligado | rotina diária | `/radar?<filtro>` | `radar_match:<filtro>:<dia>` |

A data na chave dos lembretes é a do concurso: se o edital mudar a data, o lembrete da data nova sai também.

## Regras gerais

- Aviso é só leitura para a pessoa: o texto vem do servidor ou dos gatilhos, nunca de um formulário.
- O link é sempre um caminho interno; ao abrir, passa por `safeNextPath()`.
- Avisos lidos com mais de 90 dias são apagados pela rotina diária; não lidos ficam.
- **Sem preferências de aviso** por enquanto (decisão desta etapa): todos os tipos chegam a todos; o único controle é o
  sino de cada filtro salvo. Preferências por tipo ficam para quando houver e-mail.

## Arquivos principais

- [src/lib/notifications/](../../../src/lib/notifications/): `daily.ts` (puro: tipos, rótulos, lembretes, janela do
  Radar, texto do aviso de filtro, data relativa), `cron.ts` (`runDailyNotices`), `queries.ts` (contagem e lista).
- [src/app/(app)/avisos/](../../../src/app/%28app%29/avisos/): página e `actions.ts`.
- [src/components/app-shell/notification-bell.tsx](../../../src/components/app-shell/notification-bell.tsx),
  [src/components/notifications/notice-kind-icon.tsx](../../../src/components/notifications/notice-kind-icon.tsx).
- [src/app/api/cron/avisos/route.ts](../../../src/app/api/cron/avisos/route.ts).

## Testes

- Unitários: `src/lib/notifications/daily.test.ts` (dias dos lembretes, janela sem buraco entre dias, texto e link do
  aviso de filtro, data relativa); `src/lib/radar/filter.test.ts` (filtro salvo ida e volta, cláusulas do banco).
- Integração: `tests/integration/notifications-cron.test.ts` (roda `runDailyNotices` restrito a uma conta temporária:
  lembrete de inscrição uma vez só mesmo rodando duas, aviso de filtro salvo só para o item novo e da região certa,
  sino desligado não avisa, limpeza dos lidos antigos); permissões em `tests/integration/rls-forum-sharing.test.ts`.

## Limitações

- A contagem do sino fica no layout: atualiza ao carregar a página e depois das ações de `/avisos` (que revalidam o
  layout), não em tempo real.
- Os lembretes e o aviso de filtro dependem do cron rodar todo dia; um dia sem rodar não é recuperado.
- Tela não conferida no navegador por este trabalho (sem prints nem smoke).
