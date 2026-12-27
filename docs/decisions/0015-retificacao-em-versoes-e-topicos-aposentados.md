# 0015 — Retificação vira versão do edital; tópico que sai fica aposentado, não apagado

**Contexto.** A spec (§4.3) pede: "Retificação: ao enviar uma nova versão, mostre o que mudou e avise quem está
naquele concurso". Até a revisão de 2026-12-26 só existia o número `exams.edital_version`, cujo aumento já avisava os
membros, mas sem tela, sem histórico e sem dizer o que mudou. Dois problemas apareceram ao desenhar a tela:

- **Tópico removido apagava ligações alheias.** `material_topics` e `schedule_block_topics` apontam para
  `edital_topics` com `on delete cascade`. Num concurso do catálogo, o admin salvando o conteúdo sem um tópico apagava
  em silêncio as ligações de materiais e blocos de cronograma de todo mundo que estuda aquele concurso.
- **Ler o PDF novo com IA não pode mudar nada sozinho** (regra 2) e **o site precisa funcionar sem IA** (regra 3).

**Decisão.**
- **Versões em `exam_edital_versions`.** Uma retificação começa como rascunho (um por concurso) com o PDF novo, a nota
  "o que mudou" e uma **foto** do concurso naquele momento (datas, cargos com vagas, regras e tópicos). Ao concluir,
  `publish_edital_version` grava a lista de mudanças (foto do início × dados de agora), sobe `edital_version` (o aviso
  `edital_update` sai pelo gatilho que já existia) e troca o PDF do concurso. Na primeira vez, o edital que o concurso
  tinha vira a versão anterior, para o histórico guardar o PDF original.
- **Quem registra:** quem pode editar o concurso (admin, ou o criador enquanto é privado). Membro de concurso do
  catálogo não registra: a tela aponta o fórum do concurso para avisar a administração (sem fila nova de pedidos).
- **Com IA:** a leitura do PDF novo reaproveita as etapas e o cache da leitura do edital (`ai_jobs`, escrito só pelo
  servidor), lendo o cargo da pessoa. A tela mostra as diferenças contra os dados atuais (datas, vagas, blocos, mínimo,
  duração, discursiva, tópicos novos, retirados, alterados e matéria renomeada) como caixas de marcar; nada muda até a
  pessoa aplicar. A proposta é recalculada no servidor ao aplicar: o formulário só diz quais linhas foram marcadas.
- **Sem IA (ou por escolha):** a pessoa edita nas telas que já existem e conclui; a lista de mudanças sai da mesma
  comparação foto × agora. As duas formas terminam no mesmo "Concluir".
- **Tópico que sai do edital** passa por `remove_edital_topics`: é apagado se nada aponta para ele e **aposentado**
  (`retired_at`) se tem material ou bloco de cronograma ligado. Aposentado some do conteúdo, da cobertura, das
  matérias do simulado, do desempenho e das sugestões da IA, mas as ligações continuam e ele aparece em "Retirados do
  edital". Se o mesmo texto voltar na mesma matéria, o tópico aposentado volta com as ligações. Vale também para
  salvar o conteúdo fora de uma retificação.
- **Tópico alterado pela proposta da IA mantém o id** (as ligações seguem com ele); na edição à mão, texto alterado
  continua sendo tópico novo, como antes.

**Por quê.** Guardar a lista de mudanças pronta (e não duas fotos inteiras) deixa a tela "O que mudou" barata e
estável: o texto em português sai de uma função pura, testada, e a lista não muda se o concurso for editado depois.
A foto do início resolve o caminho sem IA sem exigir um editor novo. Aposentar em vez de apagar é o único jeito de o
admin corrigir o conteúdo do catálogo sem destruir o que os membros ligaram, porque o admin nem enxerga essas
ligações (RLS); por isso a decisão fica numa função `security definer`. Respostas de questões não dependem de
`edital_topics` (ligam por matéria e assunto da lista comum), então não são afetadas.

**Alternativas descartadas.**
- **Guardar uma foto completa por versão e calcular a diferença na hora de mostrar:** mais espaço (até 2000 tópicos
  por cargo, por versão) e a comparação mudaria se a regra de comparação mudasse.
- **Bloquear a remoção de tópico com ligação:** a retificação real tira tópicos; o admin ficaria sem saída.
- **Mover as ligações do tópico removido para o "parecido" mais próximo:** chute invisível para quem estuda.
- **Fila de sugestões dos membros para o admin:** fora do escopo; o fórum do concurso já é o canal, e o admin registra.
- **Ler todos os cargos do concurso na retificação com IA:** descartado no início (cota gasta em cargos que a pessoa
  não estuda) e **revisto em 2026-12-29**: num concurso do catálogo com vários cargos, o admin ajustava à mão todos
  os outros. Agora a leitura segue pelos outros cargos que o PDF traz com o mesmo nome, se a pessoa deixar marcada a
  caixa "Ler também os outros cargos" (marcada por padrão, com o aviso de que cada cargo conta na cota); cota esgotada
  no meio termina com o que já foi lido. Cada cargo ganha a própria proposta, marcada pela pessoa antes de gravar.
  Casar por nome parecido ficou de fora: o risco de comparar o cargo errado é pior que ajustar um cargo à mão.

**Consequências.**
- Toda consulta que lista o conteúdo do cargo filtra `retired_at is null` (`getTopics`, matérias do simulado e do
  banco, desempenho, inéditas, propostas da IA). Consulta nova de `edital_topics` precisa fazer o mesmo.
- O PDF de versões antigas não é mais apagado ao trocar o edital pela edição do concurso, e a limpeza de órfãos
  (`orphan_uploads`) não o considera órfão. Excluir um concurso privado apaga os PDFs de todas as versões.
- As mudanças entram nos dados durante o rascunho (os membros já as veem). Cancelar com mudanças exige escolher:
  concluir assim mesmo (vira versão, com aviso) ou desfazer e cancelar (volta à foto do início). Antes (até
  2026-12-26) cancelar só apagava o rascunho e a foto, e num concurso público o admin podia deixar regras ou tópicos
  novos para todos sem versão nem aviso. Alternativa descartada: guardar as edições do rascunho à parte e só
  gravá-las ao concluir; exigiria duplicar as telas de edição (datas, regras, conteúdo) para escrever num rascunho.
- O aviso `edital_update` agora leva a `/concursos/<meu>/edital/versoes#versao-N`.
- Tópico aposentado que perde a última ligação é apagado (desde 2026-12-29, migration
  `20261229110000_retired_topics_cleanup.sql`): gatilho de instrução nas duas tabelas de ligação, mais uma varredura
  na limpeza diária para a corrida "ligação sai enquanto o tópico é aposentado". Antes ele ficava para sempre em
  "Retirados do edital". Descartado: só a varredura diária (o tópico ficaria até um dia na lista sem nada ligado) e
  apagar dentro das telas que desligam (são várias, e a exclusão de conta e de material apagam ligações em cascata,
  sem passar por elas).
- Migration `20261228120000_edital_versions.sql`.
