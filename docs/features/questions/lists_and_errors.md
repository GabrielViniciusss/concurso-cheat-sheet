# Listas, caderno de erros e questões no cronograma

## O que faz

Listas de questões para resolver em sequência, o caderno com tudo o que a pessoa errou e o bloco "Resolver N
questões" no cronograma do concurso (spec §4.5 e §8 item 4).

## Onde

| Rota | O que mostra |
|---|---|
| `/questoes/listas` | minhas listas, com quantas questões, respondidas, certas e barra de progresso |
| `/questoes/listas/[id]` | a lista, 10 por página, com renomear, zerar, excluir e "Pôr no cronograma" |
| `/questoes/erros` | caderno de erros por matéria, "Refazer em uma lista" |
| `/concursos/[id]` ("Hoje") | bloco com a lista: "Resolver 10 questões", "4/10 respondidas · continuar", "7/10 certas · rever" |

## Fluxo

- **Criar lista**: do filtro do banco ([bank.md](bank.md)), questão a questão ("Adicionar a uma lista", inclusive
  numa lista nova) ou do caderno de erros.
- **Resolver**: as respostas dadas dentro da lista levam `list_id`; o progresso da lista conta a última resposta de
  cada questão desde o último "zerar".
- **Zerar** (com confirmação): marca `cleared_at` nas respostas da lista. A lista recomeça; histórico, caderno de
  erros e ranking não mudam.
- **Caderno de erros** (`error_notebook()`): toda questão que a pessoa já errou; fica **pendente** enquanto a última
  resposta está errada e sai da lista de pendentes quando ela acerta ao refazer. Mostra quantas vezes errou, separa
  por matéria e abre cada questão destravada para refazer. "Refazer em uma lista" cria a lista "Refazer erros · data"
  com as pendentes.
- **Pôr no cronograma**: escolhe o concurso (os que têm cronograma ativo) e o dia; cria o dia se não existir e
  acrescenta um bloco "Questões" com o nome da lista e `schedule_blocks.list_id`. Respeita o limite de blocos por dia
  e não usa dia de folga.

## Arquivos

`src/app/(app)/questoes/listas/`, `src/app/(app)/questoes/erros/page.tsx`; `listProgress`, `listAnswers`,
`getList`, `errorNotebook`, `scheduleTargets` em `src/lib/questions/queries.ts`; `listLabel` e o link no
`BlockCard` (`src/components/schedule/block-card.tsx`).

## Testes

- `tests/integration/rls-questions.test.ts`: listas privadas e fechadas para itens alheios; caderno de erros
  pendente até acertar, só de quem chama.
- `scripts/smoke.mjs`: o erro vai para o caderno, vira lista, é refeito ("Tudo refeito"); lista do banco vai para o
  cronograma e aparece no "Hoje".
