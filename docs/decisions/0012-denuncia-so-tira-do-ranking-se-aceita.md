# 0012 — Denúncia só tira a questão do ranking depois que o admin aceita

**Contexto.** A spec (§4.5) diz que a questão denunciada "sai das estatísticas dele e vai para minha revisão". A
primeira versão aplicou isso no ranking: a resposta a uma questão denunciada pela própria pessoa saía do cálculo na
hora. Na revisão de 2026-12-26 apareceu a fraude: denunciar toda questão errada dava 100% de acerto no ranking. E a
tela de Desempenho, que são as estatísticas pessoais, não tirava as denunciadas.

**Decisão.**
- **Estatísticas pessoais (Desempenho)**: a questão denunciada sai na hora, como a spec pede. Só afeta quem denunciou.
- **Ranking**: só saem as questões **anuladas** e as que têm uma denúncia **aceita pelo admin** em `/admin/moderacao`
  (`question_reports.accepted = true`). A questão aceita sai **para todos**, porque o defeito é da questão e não de
  quem denunciou. "Dispensar" (`accepted = false`) mantém a questão contando.
- Denúncia aceita não pode ser retirada por quem denunciou (a policy de `delete` só vale para denúncia aberta).

**Por quê.** O ranking compara pessoas: nada que a própria pessoa faça sozinha pode mudar a conta dela. Uma coluna na
denúncia é o menor passo: o admin já fechava as denúncias por questão, agora fecha dizendo se aceita.

**Alternativas descartadas.**
- **O admin anular a questão** em vez de aceitar a denúncia: "anulada" é o estado oficial dado pela banca e aparece
  para todos no banco; um enunciado ambíguo ou desatualizado não é anulação.
- **Tirar a questão aceita só do ranking de quem denunciou**: quem respondeu e não denunciou continuaria contando uma
  questão que o admin reconheceu como defeituosa.
- **Limitar quantas denúncias contam por temporada**: reduz a fraude sem acabar com ela e pune quem denuncia muito por
  boa-fé.

**Consequências.** A posição no ranking pode mudar quando o admin aceita uma denúncia (para todos que responderam a
questão). Denúncias resolvidas antes desta decisão ficaram com `accepted` vazio e contam como não aceitas.
Migration `20261227120000_ranking_accepted_reports.sql`.

**Atualização (2026-12-26).** Pelo mesmo princípio (nada que a pessoa faça sozinha muda a conta dela), o ranking
passou a contar só o banco compartilhado: questão de prova publicada, respondida depois da publicação, e inédita
aprovada. Questão cadastrada à mão contava para quem a criou, que define o gabarito. Migration
`20261228130000_ranking_shared_bank_only.sql`.

**Atualização (2026-12-29).** Questão própria proposta e aceita pelo admin (`community`) entra na conta, para todos
menos o autor e só com respostas dadas depois da aceitação ([0016](0016-questao-proposta-aceita-no-banco.md)).
