# Página de desempenho

## O que faz

Mostra como a pessoa está indo num concurso e aponta onde reforçar. Abre sem IA; a IA só entra se a pessoa usar
"Propor ajuste no cronograma", que leva ao chat.

## Onde

`/concursos/[id]/desempenho` ([page.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/desempenho/page.tsx)). Entrada
"Desempenho" no menu do concurso (e em "Mais" no celular).

## Regra de contagem

- Conta só a **primeira resposta** que a pessoa deu a cada questão (`first_attempt`): refazer depois de ver o
  gabarito não infla a porcentagem; os erros refeitos ficam no caderno de erros. A página explica isso no topo.
- Questões anuladas (`correct` nulo) ficam de fora. Janela: últimos 12 meses, até 5000 respostas (a página avisa se
  cortou).
- Com menos de 10 respostas (`MIN_SAMPLE`) a porcentagem leva o selo "poucas questões" e não vira ponto fraco.

## Seções

1. **Resumo**: questões respondidas, acerto geral, erros pendentes (todas as matérias) e % do edital com material.
2. **Acertos por matéria**: as matérias do edital do cargo, na ordem do edital (também as ainda sem questão), com
   barra de acerto, certas/respondidas e, abrindo, cada assunto. Respostas de matérias fora do edital ou sem matéria
   vão para "Outras matérias". Sem respostas: estado vazio com link para o banco do concurso.
3. **Pontos fracos** (até 5): assuntos com 10+ respostas e acerto abaixo de 70%; depois, matérias nessa situação ou
   com 5+ erros pendentes, se nenhum assunto delas já entrou. Ordem: menor acerto, com os erros pendentes pesando.
   Cada um tem "Praticar" (banco do concurso filtrado por `?materia=`/`&assunto=`) e, havendo erros pendentes,
   "Caderno de erros" (`/questoes/erros?materia=`).
   - **Propor ajuste no cronograma**: link para `/concursos/[id]/chat?mensagem=…` com a mensagem pronta
     (`adjustMessage`), que só preenche a caixa; a pessoa revisa e envia, e a IA responde com uma proposta de
     cronograma como sempre ([../ai/chat.md](../ai/chat.md)). Sem IA configurada, o botão aparece desativado com a
     explicação e um link para ajustar o cronograma na mão.
4. **Evolução**: as últimas 12 semanas (segunda a domingo, no fuso da pessoa) em dois gráficos de barras com as
   mesmas semanas, um de quantidade e outro de acerto (nunca dois eixos num gráfico). Barra clara = semana com menos
   de 10 questões. Cada barra tem dica ao passar o mouse; "Ver em tabela" mostra os números.
5. **Simulados e mínimos**: os 10 simulados terminados mais recentes, nota contra o mínimo total e, com mais de um
   bloco, uma tabela por bloco com o mínimo (abaixo do mínimo em destaque e com texto para leitor de tela).
6. **Cobertura do edital**: % de tópicos com material ligado, com bloco do cronograma concluído e com questões
   respondidas, e a lista dos tópicos sem nenhum dos três. Questões só contam para tópicos ligados a um assunto do
   banco (`edital_topics.subject_topic_id`); a página diz quantos são.

## Layout

No celular, uma coluna. No computador, resumo em 4 colunas; acertos por matéria à esquerda e pontos fracos +
evolução à direita; simulados em 2 colunas; cobertura com números e lista lado a lado. Carregando: esqueleto no
formato da página.
