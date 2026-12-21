# Atraso e reorganização

## O que faz

Quando ficam blocos para trás, o "Hoje" e o cronograma mostram o aviso com "Reorganizar". A tela de reorganizar
mostra **o que muda** antes de aplicar, em dois jeitos, sem IA
([decisão 0007](../../decisions/0007-cronograma-por-conteudo-e-sem-ia.md)).

## Onde

`/concursos/[id]/cronograma/reorganizar?modo=push|fit`
([page.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/cronograma/reorganizar/page.tsx)), regra em
[src/lib/schedule/reorganize.ts](../../../src/lib/schedule/reorganize.ts), action `applyReorganization`, função
SQL `apply_schedule_plan`.

## Fluxo

1. A tela calcula a reorganização no modo escolhido (padrão: empurrar) e lista: quantos blocos atrasados, quantos
   mudam de dia, cada bloco com "de → para", a nova data do último dia de estudo, alerta se passar da data da
   prova, e o que não coube.
2. "Aplicar" recalcula com os dados do momento (a prévia pode estar velha; a regra é a mesma) e aplica o plano numa
   transação. "Agora não" volta sem mudar nada.

## Regras

- **Empurrar (`push`):** os dias atrasados (só os blocos pendentes) vêm primeiro e todo o conteúdo dos dias de hoje
  em diante anda para a frente, dia a dia, mantendo título, tipo e mistura de cada dia. Dias com algo concluído
  (inclusive hoje) e folgas ficam fixos. Se faltar dia, cria dias novos depois do fim, nos dias da semana das
  preferências e fora das folgas. O fim pode ficar mais tarde.
- **Encaixar (`fit`):** cada bloco atrasado, na ordem, vai para o primeiro dia de hoje em diante (Estudo ou Revisão)
  com menos de 3 blocos e, de preferência, sem a mesma matéria. O fim não muda; o que não cabe fica onde estava.
- Nos dois: nada concluído se move; o dia passado que ficou vazio (sem nada concluído) é apagado.
- `apply_schedule_plan` é security invoker (RLS vale), confere que dias e blocos são daquele cronograma e só apaga
  dia que ficou sem blocos.

## Testes

`schedule.test.ts` ("reorganize": nada atrasado, empurrar, folgas nos dias novos, encaixar, o que não cabe, plano já
terminado); `rls-schedules.test.ts` (função só no próprio cronograma); smoke "atraso aparece e reorganizar empurra o
plano".
