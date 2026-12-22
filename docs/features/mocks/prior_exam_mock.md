# Prova anterior como simulado

## O que faz

Qualquer prova publicada do banco vira um simulado inteiro, corrigido pelo gabarito oficial (spec §4.6): com as
questões na tela ou, quando se prefere o caderno original (ou as questões não puderam ser extraídas), pela folha de
respostas ao lado do PDF.

## Onde

- `/questoes/provas/[id]` (prova publicada e não oculta): seção "Fazer como simulado" (`PriorMockSection`).
- `/concursos/[id]/simulados/novo?modo=prova`: escolhe a prova (as da banca do concurso primeiro).
- `PriorMockForm` (`src/components/mocks/new-mock-forms.tsx`), `createPriorMockAction` → `createPriorMock`.

## Fluxo

1. Na página da prova, escolhe o concurso (um select com os meus; vem marcado o de mesma banca). Sem concurso
   nenhum, a seção explica e leva a "Cadastrar concurso". Na página do concurso, escolhe a prova.
2. Escolhe o modo:
   - **Questões na tela** (`kind = 'prior'`): itens = as questões da prova em ordem de número;
   - **Folha de respostas ao lado do PDF** (`kind = 'sheet'`, `prior_exam_id`): tantos números quanto a última
     questão da prova (editável); o caderno é o PDF da prova (bucket `provas`, link assinado).
3. Desconto por erro: padrão 1 em certo/errado e 0 em múltipla escolha, editável. Cronômetro: tempo do edital do
   concurso escolhido, editável, ou sem.
4. Abre o simulado, ainda sem começar.

## Regras e detalhes

- Regras: um bloco "Prova", peso 1, formato da prova, sem mínimos.
- Título: "Banca · ano · órgão".
- Questões ocultas não entram (quem não é admin nem as lê); anuladas entram e valem ponto para todos.
- Na folha, a correção usa a questão da prova com aquele número (`grade_mock_exam_items`); número sem questão fica
  "sem gabarito".
- Só prova publicada e não oculta.

## Arquivos

`src/components/mocks/prior-mock-section.tsx`, `src/app/(app)/questoes/provas/[id]/page.tsx`, `src/lib/mocks/create.ts`.

## Testes

`tests/integration/mocks-build.test.ts`: questões legíveis em ordem; folha do tamanho da prova corrigida pelo número,
com anulada.
