# Cronograma e "Hoje"

## O que cobre

O plano de estudo de cada "meu concurso" (spec §5) e a tela "Hoje", que é a primeira do concurso. O cronograma é
**só por conteúdo**: cada dia diz o que estudar, sem horas
([decisão 0007](../../decisions/0007-cronograma-por-conteudo-e-sem-ia.md)). Tudo aqui é privado e funciona sem IA.

Modelo: **cronograma → sessões (uma por dia) → blocos (temas do dia, até 3) → leituras** (material + seções exatas
+ observação). Blocos também apontam para os tópicos do edital que cobrem e podem levar uma lista de questões
(`schedule_blocks.list_id`): o bloco mostra "Resolver 10 questões", depois "4/10 respondidas · continuar" e
"7/10 certas · rever".

| Fluxo | Página |
|---|---|
| Montar o cronograma (vazio, preenchido pelo edital ou proposto pela IA) e preferências | [build_schedule.md](build_schedule.md) |
| Tela "Hoje" e resumo no início | [today.md](today.md) |
| Editar um dia: título, tipo, blocos, leituras, tópicos | [edit_day.md](edit_day.md) |
| Atraso e reorganização (empurrar ou encaixar) | [reorganize.md](reorganize.md) |
| Leitura aberta pelo bloco, com as seções do dia destacadas | [../materials/reader.md](../materials/reader.md) |

## Rotas

| Rota | O que é |
|---|---|
| `/concursos/[id]` | "Hoje"; `?dia=AAAA-MM-DD` mostra outro dia |
| `/concursos/[id]/cronograma` | formulário de criação (sem cronograma) ou lista de todos os dias + "Adicionar um dia" |
| `/concursos/[id]/cronograma/[dia]` | editar o dia (`[dia]` = data ISO) |
| `/concursos/[id]/cronograma/reorganizar?modo=push\|fit` | prévia e aplicação da reorganização |
| `/concursos/[id]/cronograma/preferencias` | dias de estudo, folgas, observações; excluir o cronograma |
| `/materiais/[id]?leitura=<id>` | material aberto a partir de uma leitura do bloco |

## Dados

Migrations `supabase/migrations/20261222100000_schedules.sql` e `20261222110000_schedule_by_content_only.sql`.

- `schedules`: `user_exam_id`, `status` (`draft` para propostas da IA na etapa 5, `active`). No máximo um ativo por
  concurso (índice único parcial).
- `schedule_sessions`: `schedule_id`, `date` (única por cronograma), `title`, `kind` (`study`, `mock`, `review`,
  `rest` = Estudo, Simulado, Revisão, Folga).
- `schedule_blocks`: `session_id`, `discipline` (etiqueta da matéria, texto livre), `title`, `focus`, `position`,
  `done_at` (concluído quando não nulo).
- `schedule_readings`: `block_id`, `material_id`, `sections` (`"1, 3-5"`; nulo = material inteiro), `note`,
  `position`.
- `schedule_block_topics`: `block_id` ↔ `topic_id` (tópico do edital).
- `user_exams.preferences` (`jsonb`): `{ weekdays: [0..6], daysOff: ["AAAA-MM-DD"], notes }`, lido e escrito só por
  [src/lib/schedule/preferences.ts](../../../src/lib/schedule/preferences.ts).
- Função `apply_schedule_plan(schedule_id, plan jsonb)` (security invoker): aplica uma reorganização numa transação.

**RLS:** toda linha tem `user_id`, e a chave estrangeira para o pai é composta (`(pai_id, user_id)`), inclusive a
leitura → `materials (id, owner_id)`. Como a checagem da FK compara o `user_id`, nada pendura em linha de outra
pessoa, e as policies ficam `user_id = auth.uid()`. Excluir o concurso, o material ou a conta leva junto o que
depende dele.

## Regras gerais

- Datas são dias do calendário no fuso do perfil (padrão America/Recife); "hoje" vem de `todayIn(user.timezone)`.
- Até 3 blocos por dia (`MAX_BLOCKS_PER_DAY`), cronograma de até 366 dias.
- Dia **completo** = não é folga, tem blocos e todos estão concluídos. **Atrasado** = bloco não concluído em dia que
  já passou (folgas não contam).
- A lógica que não depende do banco fica pura em [src/lib/schedule/](../../../src/lib/schedule/) (`model.ts`,
  `fill.ts`, `reorganize.ts`, `preferences.ts`) e é a que tem testes.

## Arquivos principais

- [src/lib/schedule/](../../../src/lib/schedule/): `model.ts` (tipos, progresso, atraso, dia mostrado, semana),
  `preferences.ts`, `fill.ts`, `reorganize.ts`, `schemas.ts`, `queries.ts` (`getSchedule`, `getReading`,
  `getTodaySummaries`, `getPreferences`).
- [src/app/(app)/concursos/[id]/page.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/page.tsx) ("Hoje") e
  [cronograma/](../../../src/app/%28app%29/concursos/%5Bid%5D/cronograma/) (actions, formulários, dia,
  reorganizar, preferências).
- [src/components/schedule/](../../../src/components/schedule/): `block-card.tsx`, `done-toggle.tsx`,
  `week-strip.tsx`, `schedule-list.tsx`.

## Testes

- `src/lib/schedule/schedule.test.ts`: preferências e folgas digitadas, esqueleto de dias, preenchimento pelo edital,
  dia mostrado no "Hoje", progresso, atraso, semana, **reorganização** (empurrar, encaixar, o que não cabe, plano que
  já terminou), formulários.
- `tests/integration/rls-schedules.test.ts`: só o dono lê; outra conta não pendura nada nas linhas dele (nem
  material ou tópico alheio); um cronograma ativo por concurso; `apply_schedule_plan` só no próprio cronograma;
  exclusão em cascata.
- `scripts/smoke.mjs`: criar preenchido pelo edital, "Hoje", leitura com seções destacadas, concluir bloco, novo
  bloco com leitura, atraso + reorganizar, resumo no início.

## Limitações

- Listas de questões no bloco são criadas a partir da lista (`/questoes/listas/[id]`, "Pôr no cronograma"), não
  pelo editor do dia; ver [../questions/lists_and_errors.md](../questions/lists_and_errors.md).
- A IA (etapa 5) ainda não conversa nem propõe plano; `status = 'draft'` já existe para isso.
- Mudar dias de estudo nas preferências não refaz os dias existentes; vale para os dias novos criados ao empurrar.
