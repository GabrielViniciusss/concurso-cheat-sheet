# Resultado

## O que faz

Depois de finalizar: nota no total e por bloco, comparação com os mínimos, tempo usado, todas as questões com a
resposta da pessoa e o gabarito oficial, e "Criar lista com os erros".

## Onde

`/concursos/[id]/simulados/[mockId]` finalizado (`MockResult`, `src/components/mocks/mock-result.tsx`); histórico em
`/concursos/[id]/simulados`.

## Fluxo

1. Resumo: pontos de máximo, selo "Atingiu o mínimo"/"Abaixo do mínimo" (só se há mínimo), certas, erradas, em branco,
   tempo usado (de quanto havia), mínimo total e quanto faltou; anuladas explicadas.
2. Por bloco: questões, certas, erradas, em branco, anuladas, sem gabarito, nota de máximo, peso, desconto e mínimo.
3. Questão a questão (agrupadas por bloco quando há mais de um): situação (certa, errada, em branco, anulada, sem
   gabarito), "Sua" × "Gabarito", marcada, matéria e "Ver questão" (`/questoes/[id]`, onde estão explicação, dúvida
   com a IA e anotações). Na folha de uma prova do banco, o link vem pelo número da questão.
4. "Criar lista com os erros (N)": as questões erradas viram uma lista em `question_lists` ("Erros · <título>",
   ligada ao concurso) e abre a lista.
5. Folha com PDF próprio: aviso de questões sem gabarito com o campo para digitar ou colar; salvar corrige de novo.
6. "Novo simulado" e "Excluir" (com confirmação; as respostas ao banco continuam no histórico de questões).

## Regras e detalhes

- Nota por `scoreMock(readMockRules(rules), itens)`; `answer`/`annulled` dos itens vêm da correção do banco.
- O histórico calcula a nota de cada simulado finalizado do mesmo jeito.
- As respostas das questões do banco entram em `question_answers` ao finalizar (caderno de erros, ranking).

## Arquivos

`src/components/mocks/mock-result.tsx`, `src/components/mocks/key-form.tsx`, `src/lib/mocks/queries.ts`,
`src/app/(app)/concursos/[id]/simulados/page.tsx`, `actions.ts` (`createMockErrorList`, `saveSheetKey`,
`deleteMock`).

## Testes

`src/lib/mocks/score.test.ts`; `tests/integration/rls-mocks-essays.test.ts` (correção e respostas ao banco).
