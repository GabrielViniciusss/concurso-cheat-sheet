# 0007 — Cronograma só por conteúdo, montado e reorganizado sem IA

**Contexto.** A spec (§5) previa perguntar se a pessoa prefere plano **por conteúdo** ou **por horas**, e deixa a
reorganização do atraso para a IA. A etapa 3 constrói o cronograma manual, antes da IA (etapa 5).

**Decisão.**

1. **Só por conteúdo** (pedido do dono, 2026-12-22): cada dia diz *o que* estudar (blocos com matéria, título, foco e
   leituras com seções exatas), sem horas nem minutos. Não há escolha de modo, campo de minutos nem "horas por dia".
2. **Montar sem IA:** ao criar o cronograma, dá para começar vazio ou **preencher com os tópicos do edital**
   ([src/lib/schedule/fill.ts](../../src/lib/schedule/fill.ts)): matérias alternadas, ordem do edital, tópicos
   agrupados quando não cabem, os últimos dias como revisão e os materiais ligados a cada tópico como leituras.
3. **Reorganizar sem IA:** duas regras fixas, com prévia do que muda antes de aplicar
   ([src/lib/schedule/reorganize.ts](../../src/lib/schedule/reorganize.ts)): *empurrar* (os dias atrasados vêm
   primeiro e o resto anda, podendo terminar mais tarde) e *encaixar* (cada bloco atrasado vai para o primeiro dia
   com espaço, sem mudar o fim). Nada concluído se move; folga continua folga.

**Por quê.** Pessoas diferentes levam tempos muito diferentes para o mesmo conteúdo, então um plano em horas não se
sustenta (motivo do dono). O site precisa funcionar sem IA (regra 3), inclusive para montar e recuperar o plano; e a
spec pede testes automatizados da reorganização, o que exige uma regra determinística.

**Alternativas descartadas.** Modo por horas (colunas `schedules.mode` e `schedule_blocks.minutes` chegaram a existir
na migration `20261222100000`, removidas em `20261222110000`); reorganização só pela IA (deixaria o "reorganizar"
sem função até a etapa 5); uma estratégia só (empurrar sozinho pode passar da data da prova; encaixar sozinho pode
não ter espaço).

**Consequências.** Na etapa 5 a IA propõe planos e redistribuições no mesmo formato (sessões → blocos → leituras) e
pode usar `apply_schedule_plan` para aplicar uma proposta aceita; as duas regras fixas continuam como opção sem IA.
A conversa da IA não pergunta "conteúdo ou horas".
