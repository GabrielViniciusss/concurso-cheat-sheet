# 0016 — Questão própria proposta e aceita vira a mesma questão do banco, "da comunidade"

**Contexto.** Uma questão cadastrada à mão (`origin = 'manual'`, `owner_id`) tinha "Propor ao banco", que só
preenchia `proposed_at`; nenhuma tela revisava a proposta. O banco exige, por `check`, que `manual` tenha dono e que
`original` tenha prova anterior; o ranking conta só o banco compartilhado em que ninguém do ranking define o gabarito
([0012](0012-denuncia-so-tira-do-ranking-se-aceita.md), revista em 2026-12-26). Pedido do dono (2026-12-29): aba
"Propostas" em `/admin/moderacao` com "Aceitar no banco" e "Recusar", autor creditado e avisado.

**Decisão.**
- Origem nova `community` ("Da comunidade"). **Aceitar converte a mesma linha**: `origin = 'community'`,
  `owner_id` vazio, `created_by` = autor (o crédito, "Proposta por <nome>"). O id não muda, então respostas, listas,
  marcas, anotações e dúvidas do autor continuam valendo. Daí em diante só o admin edita (o RLS de `update` e `delete`
  é pelo dono). `check`: `community` sempre com `proposal_reviewed_at`.
- **Recusar** deixa a questão privada e limpa `proposed_at`: o autor pode corrigir e propor de novo.
  `proposal_reviewed_at`/`proposal_reviewed_by` guardam a última decisão.
- Só `review_question_proposal(id, accept, seen_updated_at)` decide (`security definer`, confere `is_admin()`). Ela
  exige o `updated_at` que o admin leu: se o autor editou depois (por exemplo, trocou o gabarito), nada muda e a tela
  pede para conferir a versão nova. Ninguém tem `grant` em `origin` nem `owner_id` para update, e o insert só aceita
  `manual` com o próprio dono ou `original`.
- **Ranking:** conta, para **todos menos o autor**, as respostas dadas **depois da aceitação**. O gabarito foi
  conferido por um admin, mas quem o escreveu sabe a resposta, e antes da aceitação a questão era privada (só o autor
  respondia).
- Aviso novo `question_proposal` para o autor nos dois casos.

**Por quê.** Converter mantém tudo o que o autor já tinha ligado à questão e não deixa duas cópias (a privada e a do
banco) aparecendo para ele na busca. Uma origem própria deixa as regras claras em todo lugar que já separa por origem
(selo, filtro, ranking, RLS) sem afrouxar os `check` de `manual` e `original`. Conferir a versão vista evita aceitar
um gabarito que o admin não leu.

**Alternativas descartadas.**
- **Copiar para uma questão nova do banco**: o autor ficaria com duas questões iguais (a privada e a do banco), e as
  respostas e listas dele ficariam na privada.
- **Manter `origin = 'manual'` sem dono**: exigiria afrouxar o `check` `(origin = 'manual') = (owner_id is not null)`,
  e "Minha" passaria a significar duas coisas na tela e no código.
- **Contar no ranking também para o autor**: ele escreveu o gabarito; seria o mesmo furo que tirou as questões
  cadastradas à mão do ranking.
- **Não contar no ranking**: o gabarito passou por um admin, como a inédita aprovada; a questão é do banco de todos.
- **Recusa definitiva** (sem propor de novo): o motivo mais comum de recusa (gabarito ou enunciado a acertar) se
  resolve editando.

**Consequências.** A qualidade da questão aceita depende da leitura do admin; para tirar do banco depois, há
"Ocultar do banco" e a denúncia aceita. A proposta aceita não volta a ser privada. Migrations
`20261229100100_question_origin_community.sql` (valor novo do enum, em arquivo separado porque não pode ser usado na
transação que o cria) e `20261229100200_question_proposals.sql`.
