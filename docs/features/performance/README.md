# Desempenho

## O que cobre

Spec §4.8, etapa 8: por concurso, acertos por matéria e assunto, evolução no tempo, simulados comparados com os
mínimos e cobertura do edital, com os pontos mais fracos em destaque e "Propor ajuste no cronograma" pelo chat. Tudo
calculado a partir do que já existe (respostas, caderno de erros, simulados, ligações de material, blocos do
cronograma); não há tabela própria nem migration.

| Fluxo | Página |
|---|---|
| Página de desempenho, regras de contagem e pontos fracos | [performance_page.md](performance_page.md) |

## Rotas

| Rota | O que é |
|---|---|
| `/concursos/[id]/desempenho` | desempenho do concurso |

## Dados lidos

- `question_answers` da pessoa: só `first_attempt = true`, `correct` não nulo, últimos 12 meses, até 5000 linhas,
  com `questions.subject_id`/`subject_topic_id` e os nomes em `subjects`/`subject_topics`. Saem as questões que a
  pessoa denunciou (`question_reports`, spec §4.5) e as anuladas depois da resposta (decisão 0012).
- `edital_topics` do cargo (matéria via `subject_id`, assunto via `subject_topic_id`) e `material_topics` (só as
  ligações da própria pessoa, pelo RLS).
- `schedule_block_topics` com `schedule_blocks.done_at` preenchido, nos cronogramas deste concurso.
- `error_notebook()` (erros pendentes) e a matéria dessas questões.
- `mock_exams` terminados do concurso, com a nota de `scoreMock` (`listMocks`).

## Arquivos principais

- [src/lib/performance/model.ts](../../../src/lib/performance/model.ts) (puro): `bySubject`, `weekly`, `coverage`,
  `weakPoints`, `adjustMessage` e os limites (`MIN_SAMPLE`, `WEAK_RATE`, `MANY_PENDING`).
- [src/lib/performance/queries.ts](../../../src/lib/performance/queries.ts) e
  [report.ts](../../../src/lib/performance/report.ts) (junta tudo para a página).
- [src/components/performance/charts.tsx](../../../src/components/performance/charts.tsx): barras em CSS com os
  tokens do tema, sem biblioteca de gráfico.
- [page.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/desempenho/page.tsx).

## Testes

- `src/lib/performance/model.test.ts`: agregação por matéria/assunto, "outras matérias", semanas no fuso da pessoa,
  cobertura, pontos fracos e a mensagem do chat.
- `tests/integration/performance.test.ts`: as consultas contra o banco real (primeira resposta com nomes, material
  ligado, bloco concluído, erros pendentes).
