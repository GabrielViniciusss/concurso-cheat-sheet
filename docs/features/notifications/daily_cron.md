# Rotina diária de avisos

## O que faz

Uma vez por dia cria os avisos que dependem do calendário ou de itens novos do Radar e apaga avisos lidos antigos.
Os demais tipos são criados na hora pelos gatilhos do banco ([README](README.md#tipos-de-aviso-e-quem-cria)).

## Onde

`GET /api/cron/avisos` ([route.ts](../../../src/app/api/cron/avisos/route.ts)), agendada em `vercel.json` para
`0 15 * * *` (15:00–15:59 UTC no Hobby, uma hora depois do cron do Radar). Autenticação como os outros crons:
`Authorization: Bearer $CRON_SECRET`, senão 401. `maxDuration` 300 s. A lógica é `runDailyNotices(admin, now, scope?)`
em [src/lib/notifications/cron.ts](../../../src/lib/notifications/cron.ts); as regras puras ficam em
[daily.ts](../../../src/lib/notifications/daily.ts).

## Fluxo

1. **Lembretes de data** (`registration_deadline`, `exam_date`):
   - busca os concursos (`exams`) com fim das inscrições ou data da prova entre ontem e daqui a 8 dias (dia de
     Brasília, com margem para os fusos do Brasil), depois os `user_exams` desses concursos e o fuso de cada pessoa
     (`profiles.timezone`, padrão `America/Recife`);
   - com o "hoje" **no fuso da pessoa**: inscrições terminam em 3 dias ("Inscrições terminam em 3 dias: <concurso>") e
     no dia ("Inscrições terminam hoje: …"); prova em 7 dias ("Prova em 7 dias: …") e na véspera ("A prova é amanhã:
     …"). Link para o concurso (`/concursos/<user_exam>`).
2. **Concurso novo num filtro salvo** (`radar_match`):
   - "novo" = `radar_items.first_seen_at` dentro da janela de 24 h que termina às 15:00 UTC mais recentes
     (`radarMatchWindow`). Dias seguidos cobrem janelas encostadas, sem buraco nem sobreposição: cada item é
     anunciado uma vez. Rodar de novo no mesmo dia dá a mesma janela e a mesma chave;
   - se nenhum item visível entrou na janela, para aqui (uma consulta `head`);
   - para cada filtro salvo com `notify = true`: a mesma consulta do Radar (`radarFilterClauses` + `matchesText` de
     `src/lib/radar/filter.ts`, com "só abertas" pelo dia de Brasília quando o filtro não inclui encerrados), limitada
     à janela e a 1000 itens;
   - um aviso por filtro por dia: "3 concursos novos para “<nome>”", texto com os três primeiros títulos ("e mais N"),
     link `/radar?<parâmetros do filtro>` (se passar de 500 caracteres, `/radar`).
3. **Limpeza:** apaga avisos lidos criados há mais de 90 dias.
4. Tudo passa por `public.notify()`, em lotes de 20 chamadas paralelas. Cada parte roda mesmo se outra falhar; a
   resposta traz `{ reminders, radarMatches, removed, errors }` e status 500 se houve erro.

## Regras e detalhes

- **Por que uma janela fixa e não "as últimas 26 h"**: com 26 h, um item visto entre 13h e 15h UTC entraria em dois
  dias seguidos. A janela termina na hora do cron, então o horário variável do Hobby (até 59 min) não muda nada: o
  cron do Radar roda das 14:00 às 14:59 (+ até 5 min) e o que entrar depois das 15:00 vai para a janela do dia seguinte.
  Mudou o horário do cron em `vercel.json`? Mude o `hourUtc` padrão de `radarMatchWindow` junto.
- A janela é calculada sem coluna nova: não há "última conferência" por filtro. Um dia sem rodar não é recuperado.
- `scope` (`{ userIds }`) restringe tudo a algumas contas: só o teste de integração usa, para não mexer nos dados de
  outras pessoas no banco hospedado.
- Concursos em que a pessoa já se inscreveu também recebem o lembrete de inscrição (o site não sabe da inscrição).

## Arquivos

`src/app/api/cron/avisos/route.ts`, `src/lib/notifications/cron.ts`, `daily.ts`, `src/lib/radar/filter.ts`
(`radarFilterClauses`, `matchesText`, `radarFilterFromStored`), `vercel.json`.

## Testes

- `src/lib/notifications/daily.test.ts`: dias dos lembretes, faixa de datas, janela antes/depois das 15:00 UTC e sem
  buraco entre dias, texto e link do aviso de filtro.
- `tests/integration/notifications-cron.test.ts`: contra o banco real, com conta temporária e `scope`.

## Limitações

- A rota em si (HTTP, segredo) não tem teste automático; só a função.
- Muitos filtros salvos = uma consulta por filtro. Serve para o tamanho atual; com milhares, agrupar por filtro igual.
