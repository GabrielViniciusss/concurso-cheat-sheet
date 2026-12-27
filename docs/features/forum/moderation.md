# Moderação

## O que faz

Onde o administrador cuida das denúncias do fórum e das questões reportadas (spec §4.9 e §4.5 "Manter atualizado:
denúncia") e revisa as inéditas da IA antes de elas aparecerem para todos
([decisão 0014](../../decisions/0014-ineditas-com-revisao.md)).

## Onde

| Rota / componente | O que mostra |
|---|---|
| `/admin/moderacao` | só admin (os demais recebem 404); abas `?aba=forum` (padrão), `questoes`, `ineditas`, `propostas`, `ocultas`, `bloqueios`, com a contagem de abertas (em `ineditas`, as pendentes; em `propostas`, as que esperam) |
| `/conta` | seção "Administração" (só admin) com os links para a moderação e para os pedidos do catálogo |
| `/questoes/[id]` | para o admin, "Moderação" ao lado de "Ocultar do banco"; em inédita pendente, também "Aprovar inédita" e "Recusar" (e "Moderação" leva à aba `ineditas`); em inédita recusada, "Aprovar inédita" e "Voltar para a fila" (e "Moderação" leva às recusadas); em questão própria de outra pessoa proposta ao banco, "Aceitar no banco" e "Recusar" (e "Moderação" leva às propostas) |
| Publicações no fórum | para o admin, **Ocultar/Mostrar** e **Fixar/Desafixar** direto na publicação |

Página e actions em `src/app/(app)/admin/moderacao/`; leituras em `src/lib/forum/moderation.ts` e, para a fila de
inéditas, `src/lib/questions/inedita-review.ts`; para as propostas, `src/lib/questions/proposal-review.ts` e o
formulário `src/components/questions/proposal-review-form.tsx`; formulário de bloqueio em `src/components/forum/block-form.tsx`.

## Fluxo

1. **Denúncias do fórum**: uma linha por publicação com denúncia aberta (mais denunciadas primeiro): autor, data,
   tipo (questão/concurso, resposta), selos, o começo do texto (abre o texto inteiro), **Ver no fórum**, as denúncias
   (até 5 motivos com data). Ações:
   - **Marcar resolvida**: fecha todas as denúncias abertas daquela publicação;
   - **Ocultar / Mostrar**: ocultar também fecha as denúncias abertas;
   - **Fixar / Desafixar** (só raiz);
   - **Apagar** (de vez, com confirmação): leva respostas, votos e denúncias;
   - **Bloquear autor**, com motivo opcional (ou o selo "Autor bloqueado").
2. **Publicações ocultas**: as 100 mais recentes, para **Mostrar** de novo ou **Apagar**.
3. **Bloqueios**: quem está bloqueado, quando e por quê; **Desbloquear**.
4. **Questões reportadas**: uma linha por questão com denúncia aberta (`question_reports`): fonte, começo do enunciado,
   **Abrir a questão**, os motivos. Ações: **Aceitar: tem problema** (fecha as denúncias com `accepted = true`: a
   questão sai do ranking de todos), **Dispensar** (fecha com `accepted = false`: continua contando) e, em questão do
   banco compartilhado, **Ocultar do banco / Mostrar no banco** (`questions.hidden`). Ver
   [decisão 0012](../../decisions/0012-denuncia-so-tira-do-ranking-se-aceita.md).
5. **Inéditas**: as inéditas com `review_status = 'pending'`, as mais antigas primeiro (até 100): selo "Inédita, não
   revisada", matéria, assunto, banca de estilo e dificuldade, o enunciado e as alternativas em Markdown (a do gabarito
   destacada), **Gabarito**, **Explicação** (abre), **Base** (`ai_basis`), "Gerada por <nome de exibição> · data" e
   **Abrir a questão**. Ações: **Aprovar** (todos passam a ver; conta no ranking; ganha fórum), **Recusar** (com
   confirmação: fica só com quem gerou, marcada como recusada, fora da busca e do ranking) e, com mais de uma na fila,
   **Aprovar as N** (com confirmação). Todas chamam `review_ineditas`, que confere `is_admin()` e só mexe nas
   pendentes e avisa quem gerou (`inedita_review`, um aviso por pessoa e revisão). Fila vazia: "Nenhuma inédita
   esperando revisão". A que voltou de uma recusa traz o selo "Voltou para a revisão". Uma inédita muito parecida
   com outra pendente ou com uma aprovada da mesma matéria (mesma conta de `similarity.ts` da geração,
   `findLookalikes`) mostra **"Parecida com outra inédita"**, "também na fila" ou "já aprovada", com **Comparar**
   (abre a outra). Num par da fila, as duas são marcadas; o admin aprova uma e recusa a outra.
6. **Inéditas recusadas** (`?aba=ineditas&ver=recusadas`, o segundo botão acima da fila): as recusadas, as mais
   recentes primeiro (até 100), com o mesmo cartão e o selo "Recusada em <data>". Ações: **Aprovar** e **Voltar para
   a fila**, pela função `set_inedita_review(ids, 'rejected', 'approved' | 'pending')`, que confere `is_admin()`, só
   mexe nas que ainda estão recusadas (dois admins ao mesmo tempo não desfazem um ao outro), grava em `reviewed_at`
   e `reviewed_by` a última ação e avisa quem gerou. Vazia: "Nenhuma inédita recusada".
7. **Propostas** (`?aba=propostas`): as questões próprias com "Propor ao banco" (`origin = 'manual'`,
   `proposed_at` preenchido), a proposta mais antiga primeiro (até 100): matéria, assunto, dificuldade, enunciado e
   alternativas em Markdown (a do gabarito destacada), **Gabarito** (marcado pelo autor), **Explicação**, aviso se não
   tem matéria, "Proposta por <nome de exibição> · data" e **Abrir a questão**. Ações (`reviewProposal`, com
   mensagem na tela): **Aceitar no banco** e **Recusar**, pela função `review_question_proposal(id, accept,
   seen_updated_at)`: confere `is_admin()`; recusa com "O autor mudou a questão…" se o autor editou depois que a
   página abriu (`updated_at` diferente); aceita convertendo a mesma linha (`origin 'community'`, sem dono,
   `created_by` = autor); recusa limpando `proposed_at`; grava `proposal_reviewed_at`/`_by` e avisa o autor
   (`question_proposal`). Vazia: "Nenhuma questão proposta". Ver
   [decisão 0016](../../decisions/0016-questao-proposta-aceita-no-banco.md).

## Regras e detalhes

- Cada action confere `isAdmin` de novo. O gabarito da fila vem de `question_answer_key`, que o devolve ao admin. Fórum e denúncias usam o cliente da sessão: o RLS (`is_admin()`) deixa o
  admin ler e resolver `forum_reports` e `question_reports`, mudar `status`/`pinned`, apagar publicações e mexer em
  `forum_blocks`; o trigger de `forum_posts` também confere. Só ocultar uma questão usa `createAdminClient()` (como o
  botão que já existia na página da questão).
- O admin não bloqueia a própria conta.
- Resolver uma denúncia de questão não muda o ranking: a questão continua fora dos números de quem a denunciou.
- A pessoa bloqueada continua lendo; ao tentar publicar vê "Sua conta está bloqueada no fórum…".

## Testes

Permissões em `tests/integration/rls-forum-sharing.test.ts` (só o admin oculta; bloqueio),
`tests/integration/rls-questions.test.ts` (denúncia de questão), `tests/integration/inedita-review.test.ts` (só o
admin revisa inédita; quem vê antes e depois; rever a recusa) e `tests/integration/question-proposals.test.ts` (só o
admin aceita ou recusa proposta; versão vista; aviso ao autor; os outros veem depois de aceita; ranking). A tela não tem teste automático.

## Limitações

- Sem histórico das denúncias resolvidas nem registro de quem resolveu (a revisão das inéditas grava em
  `reviewed_by` e `reviewed_at` só a última ação, sem tela de histórico).
- Proposta aceita não volta a ser privada: para tirar do banco, "Ocultar do banco" ou a denúncia aceita.
