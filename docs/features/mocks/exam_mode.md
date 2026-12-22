# Modo prova

## O que faz

A prova em andamento: cronômetro que continua certo se a página fechar, respostas salvas na hora, navegação entre
questões, marcação "para revisar" e "Finalizar" com confirmação. Sem gabarito, explicação, IA ou fórum (spec §4.6).

## Onde

`/concursos/[id]/simulados/[mockId]` quando começou e não terminou. `MockRunner` (questões na tela) e `AnswerSheet`
(folha), ambos sobre `useMockSession` (`src/components/mocks/use-mock-session.ts`); peças em `exam-chrome.tsx`.

## Fluxo

1. Antes de começar, a página mostra questões, tempo, blocos (formato, peso, desconto, mínimo), avisos de falta de
   questões e "Começar agora" (`start_mock_exam` grava início e prazo) ou "Excluir".
2. **Questões na tela**: uma por vez (texto-base, recorte da figura, enunciado, alternativas renderizados no
   servidor), "Anterior"/"Próxima", "Deixar em branco", "Marcar para revisar". Navegador com os números: respondida
   preenchida, marcada com uma bandeirinha, a atual contornada. No computador, painel lateral fixo com cronômetro,
   progresso, navegador e "Finalizar"; no celular, barra fixa no topo com cronômetro, progresso e o botão "Questões"
   que abre o navegador.
3. **Salvar**: cada clique atualiza o item (`saveMockChoice`/`saveMockMark`) de forma otimista e mostra "Salvando…",
   "Salvo" ou "Não salvou" com "Tentar de novo". Respostas fora do prazo voltam recusadas pelo RLS e disparam a
   finalização.
4. **Cronômetro**: restante = `deadline_at` − (agora do aparelho + diferença para o servidor medida quando a página
   chega). Destaque nos 5 minutos finais; leitores de tela ouvem 10, 5 e 1 minuto. Sem cronômetro: "Sem cronômetro".
5. **Finalizar**: diálogo com quantas respondeu, os números em branco e os marcados; confirma → `finish_mock_exam`
   (corrige e grava as respostas do banco) → resultado. No fim do tempo o navegador finaliza sozinho ("O tempo
   acabou. Corrigindo…"); se a página estava fechada, ela finaliza ao abrir.

## Regras e detalhes

- O gabarito não chega ao navegador: `getQuestions(ids, { withKey: false })`, só o necessário vai como props; a
  observação de status fica de fora.
- Ao navegar para outra página e voltar, a prova reaparece com o estado de antes (React Activity) e o cronômetro
  recalcula.
- Alvos de toque ≥ 40 px; alternativas e letras são rádios (setas do teclado funcionam).

## Arquivos

`src/app/(app)/concursos/[id]/simulados/[mockId]/page.tsx`, `src/components/mocks/use-mock-session.ts`,
`mock-runner.tsx`, `answer-sheet.tsx`, `exam-chrome.tsx`, `src/app/(app)/concursos/[id]/simulados/actions.ts`.

## Testes

`tests/integration/rls-mocks-essays.test.ts` (respostas só com a prova aberta, nunca as colunas de correção, prazo);
`src/lib/mocks/build.test.ts` (`mockState`).
