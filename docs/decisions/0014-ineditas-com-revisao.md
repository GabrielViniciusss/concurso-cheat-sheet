# 0014 — Inéditas entram no banco esperando revisão do admin

**Contexto.** As inéditas da IA ([features/questions/ineditas.md](../features/questions/ineditas.md)) passam por
duas conferências automáticas (parecidas com o banco, por código; resolvida por outra chamada da IA sem ver o
gabarito) e entravam direto no banco compartilhado, visíveis para todo mundo e contando no ranking. Na revisão de
2026-12-26 o dono pediu (item 6): "Inéditas da IA com selo e fila de revisão. Mostre a marca 'inédita, não revisada'
e uma fila em /admin/moderacao. Quem gerou vê a questão na hora; os outros, quando o admin aprovar." Uma IA que
confere outra do mesmo provedor deixa passar gabarito errado, e o ranking é comparado entre pessoas.

**Decisão.**
- `questions.review_status` (`pending`, `approved`, `rejected`; só em inédita, vazio nas outras origens, por
  `check`), `reviewed_at` e `reviewed_by`. Toda inédita nova nasce `pending` (gatilho `questions_review_default`, que
  vale mesmo se o servidor esquecer de mandar).
- **Quem vê**, no RLS de `questions`: a inédita pendente ou recusada só para quem a gerou (`created_by`) e para os
  admins; aprovada, para todos. As funções `security definer` repetem a regra: `question_answer_key` (gabarito),
  `ranking`; a policy de `forum_posts` só aceita publicação em inédita aprovada.
- **Ranking**: inédita só conta depois de aprovada, para todos (inclusive quem gerou). Recusada nunca conta.
- **Recusada fica com quem gerou**, marcada "Inédita recusada na revisão", fora da busca do banco (`search_questions`)
  e dos simulados, sem fórum. As respostas, listas, anotações e dúvidas que a pessoa já tinha continuam. Nada é
  apagado.
- **Revisar** é a função `review_ineditas(ids, approve)`: confere `is_admin()`, mexe só nas pendentes e grava quem e
  quando. Ninguém tem `grant update` nas colunas da revisão (nem a sessão do admin).
- Tela: selo "Inédita, não revisada" (quem gerou e admin) e aba "Inéditas" em `/admin/moderacao`, com enunciado,
  alternativas, gabarito, explicação, base, quem gerou e quando; "Aprovar", "Recusar" e "Aprovar as N" (lote).

**Por quê.** A visibilidade é regra de dado, não de tela: o RLS e as funções garantem que a inédita não aparece para
ninguém antes da revisão, mesmo por consulta direta à API. Guardar a recusada com quem gerou não quebra a lista que a
pessoa já montou com ela, e a marca avisa que o gabarito pode estar errado. Um estado em texto com `check` é o mesmo
padrão das outras colunas de estado do projeto e cabe numa coluna só.

**Alternativas descartadas.**
- **Recusada apagada**: apagaria respostas, marcas e dúvidas de quem gerou e mudaria o caderno de erros dela.
- **Recusada escondida também de quem gerou** (`hidden`): a questão sumiria das listas da pessoa sem explicação.
- **Reaproveitar `hidden`** para "não revisada": `hidden` esconde de todos, inclusive de quem gerou, e já é usado
  pelo admin para tirar questão do banco.
- **Inédita pendente contando no ranking de quem gerou**: quem gera questões fáceis subiria no ranking antes de
  qualquer revisão.
- **Avisar quem gerou quando o admin decide** (notificação): ficou de fora na primeira versão porque exigiria um tipo
  novo de aviso. Entrou depois (2026-12-26, migration `20261228160000`): sem ele, a pessoa não sabia quando as questões
  passavam a valer para todos. Um aviso por pessoa e revisão, para a aprovação em lote não encher os avisos.

**Revisto em 2026-12-29** (migration `20261229100000`): a recusa se revê. O admin aprova uma recusada ou a devolve
para a fila (`set_inedita_review(ids, de, para)`, que exige o estado que o admin viu); aprovada não volta (para tirar
do banco há "Ocultar do banco" e a denúncia aceita). `reviewed_at`/`reviewed_by` guardam a última ação.

**Consequências.** Quem gera vê as inéditas na hora; os outros só depois da revisão, então o banco de inéditas
depende do ritmo do admin. A conferência de parecidas, ao gerar, comparava só com o que a pessoa vê (originais,
inéditas aprovadas e as dela): duas pessoas podiam gerar questões parecidas enquanto as duas esperavam revisão. Desde
2026-12-29 ela compara também, pelo servidor, com as pendentes de outras pessoas da mesma matéria e banca, e a fila do
admin marca "Parecida com outra inédita". Inéditas que existiam antes (nenhuma em produção) entraram na fila. Migration
`20261228110000_inedita_review.sql`.
