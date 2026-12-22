# Tela "Hoje"

## O que faz

Mostra o que estudar no dia: o dia do cronograma com seus blocos, o progresso, a semana e o cronograma inteiro
recolhido. É a primeira tela do concurso (`/concursos/[id]`).

## Onde

[src/app/(app)/concursos/[id]/page.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/page.tsx), componentes em
[src/components/schedule/](../../../src/components/schedule/). O cabeçalho (concurso, cargo, contagem até a prova)
vem do layout do concurso.

## Fluxo (de cima para baixo, spec §5)

1. Cabeçalho do concurso com "faltam N dias".
2. **Progresso:** blocos concluídos e dias completos.
3. Aviso discreto de **atraso** ("2 blocos ficaram para trás") com "Reorganizar" ([reorganize.md](reorganize.md)).
4. **Dia:** data, botões Anterior / Hoje / Próxima (`?dia=`), título e tipo, blocos. Cada bloco: etiqueta da
   matéria, título, foco, botões das leituras ("SQL essencial · seções 1, 2", abre o material com o aviso do dia), o
   **atalho de prática** quando o bloco pede (`practiceLink` em `block-card.tsx`: bloco de discursiva ou redação →
   "Treinar a discursiva"; dia de simulado ou bloco com "simulado" no título → "Fazer um simulado") e a
   caixa **Concluir** (muda na hora e volta se o servidor recusar). Folga mostra "Dia de descanso"; dia vazio leva ao
   editor. "Editar este dia" abre o editor.
5. **Semana** (segunda a domingo) com hoje marcado e dias completos com ✓.
6. **Cronograma completo** recolhido (`<details>`), semana a semana, com ✓ e ⚠ por dia.

No computador: progresso no topo, dia à esquerda, semana fixa à direita.

## Regras e detalhes

- `pickDay`: sem `?dia=` mostra hoje; sem sessão hoje, mostra a próxima e avisa; antes do início, mostra o primeiro
  dia e quantos faltam ("começa em 3 dias"); depois do fim, o último dia.
- Sem cronograma: estado vazio com "Montar cronograma".
- Concluir um bloco de outro dia (adiantado) é permitido.
- **Início (`/inicio`):** cada concurso mostra "Hoje: <título> · 1/2 blocos", "Hoje: folga", "Sem sessão hoje" ou
  "Sem cronograma ainda", e "N blocos atrasados" (`getTodaySummaries`).

## Testes

`schedule.test.ts` ("Hoje": dia mostrado, vizinhos, progresso, atraso, semana); smoke "“Hoje” mostra a sessão…",
"concluir bloco atualiza o progresso", "início mostra … o resumo do “Hoje”".
