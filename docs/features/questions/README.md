# Banco de questões e caderno de erros

## O que cobre

Spec §4.5, etapa 4: provas anteriores enviadas em PDF e extraídas **por código**, conferência antes de entrar no
banco, banco com filtros, listas, respostas, marcações, caderno de erros, ranking e o botão de questões nos blocos
do cronograma. Sem IA: a classificação (matéria, assunto, dificuldade) é manual e em lote; com IA (etapa 5) ela
pode preencher a mesma classificação como sugestão, sem mexer no gabarito ([ai_classification.md](ai_classification.md)).

Quatro origens de questão, sempre identificadas na tela:

- **original**: saiu de uma prova real (`prior_exam_id`), com banca, ano, órgão, cargo e número;
- **ai** (inédita): criada pela IA no estilo de uma banca e conferida antes de entrar; até um admin aprovar, só quem
  gerou a vê ([ineditas.md](ineditas.md), [decisão 0014](../../decisions/0014-ineditas-com-revisao.md));
- **manual**: cadastrada à mão, **privada** de quem cadastrou (`owner_id`), que pode propor a entrada no banco;
- **community** ("Da comunidade"): questão própria proposta e **aceita por um admin** na aba "Propostas" de
  `/admin/moderacao`; a mesma linha vira questão do banco, com o nome de quem propôs (`created_by`)
  ([decisão 0016](../../decisions/0016-questao-proposta-aceita-no-banco.md)).

| Fluxo | Página |
|---|---|
| Extração de prova e gabarito em PDF (por código) | [extraction.md](extraction.md) |
| Enviar prova, conferir, classificar em lote e publicar | [upload_and_review.md](upload_and_review.md) |
| Provas anteriores do concurso: procurar na web, importar PDF público, pedido de ajuda; ponto de encaixe da busca diária | [prior_search.md](prior_search.md) |
| Classificar a prova com IA (sugestão; divergência do gabarito) | [ai_classification.md](ai_classification.md) |
| Banco com filtros, aba do concurso, filtros salvos | [bank.md](bank.md) |
| Resolver, marcar, anotar, reportar; questões próprias | [solving.md](solving.md) |
| Listas, caderno de erros, questões no cronograma | [lists_and_errors.md](lists_and_errors.md) |
| Ranking por temporada | [ranking.md](ranking.md) |
| Perfil da banca (por código): o que cai, formato, tamanho e estilo | [banca_profile.md](banca_profile.md) |
| Questões inéditas da IA no estilo da banca, com conferência | [ineditas.md](ineditas.md) |
| Tirar dúvida com a IA na questão, dúvidas salvas, "Minhas dúvidas" | [doubts.md](doubts.md) |
| Fórum da questão, publicar dúvida no fórum, moderação das questões reportadas | [../forum/README.md](../forum/README.md) |

## Rotas

| Rota | Página |
|---|---|
| `/questoes` | banco geral (abas: Banco, Listas, Caderno de erros, Minhas dúvidas, Provas, Ranking) |
| `/questoes/[id]`, `/questoes/[id]/editar`, `/questoes/nova` | questão; questão própria |
| `/questoes/[id]/forum` | fórum da questão (só banco compartilhado; escondido até responder), ver [../forum/question_forum.md](../forum/question_forum.md) |
| `/questoes/listas`, `/questoes/listas/[id]` | listas |
| `/questoes/erros` | caderno de erros |
| `/questoes/duvidas` | minhas dúvidas (respostas da IA salvas), com busca e filtro por matéria |
| `/questoes/provas`, `/questoes/provas/nova`, `/questoes/provas/[id]` | provas anteriores, envio (aceita dados e PDFs já baixados pela URL), conferência |
| `/questoes/ranking` | ranking |
| `/questoes/bancas/[id]` | perfil da banca (`?cargo=`, `?concurso=`) |
| `/concursos/[id]/questoes` | aba do concurso (matérias do edital, banca do concurso; "Perfil da banca"; "Gerar questões inéditas"; "Provas anteriores") |
| `/concursos/[id]/questoes/provas` | provas da banca no banco, procurar na web, importar PDF público, pedido de ajuda ([prior_search.md](prior_search.md)) |

Código: `src/lib/questions/` (`model.ts` puro: rótulos, filtros, Markdown escapado, contagem; `queries.ts`;
`import.ts` grava a extração; `schemas.ts`; `profile.ts`, `profile-queries.ts` e `profile-cache.ts` o perfil da
banca, em cache por banca; `ineditas.ts`, `inedita-prompts.ts` e `similarity.ts` as inéditas), `src/lib/prior-search/` (busca, download e pedido de ajuda das
provas anteriores), `src/components/questions/`, `src/app/(app)/questoes/`.

## Dados

Migrations `supabase/migrations/20261223100000_question_bank.sql` (catálogo compartilhado),
`20261223110000_question_study.sql` (o que cada pessoa faz) e as seguintes do dia 23 (busca, caderno de erros,
contagens, correções).

**Compartilhado**

- `subjects` (matéria) e `subject_topics` (assunto): a lista comum a todas as bancas. Ninguém insere direto:
  `ensure_subject(nome)` e `ensure_subject_topic(matéria, nome)` acham o nome ignorando acento e caixa
  (`fold_text`) ou o criam.
- `edital_topics.subject_id` é preenchido sozinho pelo nome da matéria (trigger `edital_topics_subject`);
  `subject_topic_id` liga o tópico a um assunto.
- `bancas.originals_hidden`: o administrador esconde todas as originais de uma banca sem apagar o histórico.
- `prior_exams` (prova anterior): banca, ano, órgão, cargo, link oficial, formato, PDF da prova (`booklet_path`,
  `booklet_sha256` único: o mesmo arquivo não é processado de novo), gabarito (`answer_key_path`, seção escolhida),
  `status` (`review` → `published`), `hidden`, `uploaded_by`, `published_at`.
  - Em conferência (`review`), só quem enviou (e o admin) vê e edita a prova e as questões dela.
  - Publicada, todo mundo com conta vê; daí em diante só o admin edita. Quem enviou publica uma vez e não volta.
- `question_contexts`: texto-base de itens do Cebraspe (vários itens julgam o mesmo texto).
- `questions`: `origin`, `owner_id`, `prior_exam_id`, `context_id`, `number`, `format` (`multiple_choice`,
  `true_false`), `statement` (Markdown), `options` (`[{letter, text}]`), `answer` (A–E ou C/E), `status` (`valid`,
  `annulled`, `outdated` + `status_note`), `subject_id`, `subject_topic_id`, `difficulty` (1–3), `explanation`,
  `page` e `region` (recorte da página), `has_figure`, `flags` (o que a extração achou duvidoso), `hidden`,
  `proposed_at`, `search` (texto completo em português). Inéditas (migration `20261224140000`): `banca_id` (banca
  de estilo; a busca filtra por ela quando não há prova) e `ai_basis` (≤ 500, tópico, banca, base do perfil e em
  que se inspirou); só o servidor (service role) grava inédita. Revisão (migration `20261228110000`):
  `review_status` (`pending`, `approved`, `rejected`; só em inédita, por `check`; nasce `pending` pelo gatilho
  `questions_review_default`), `reviewed_at`, `reviewed_by`. A policy de `select` mostra a inédita pendente ou
  recusada só a quem gerou (`created_by`) e ao admin; só `review_ineditas(ids, approve)` e
  `set_inedita_review(ids, de, para)` (admin, migration `20261229100000`) mudam o estado. Propostas (migrations
  `20261229100100` e `20261229100200`): origem `community`, `proposal_reviewed_at` (legível) e `proposal_reviewed_by`
  (última decisão do admin); só `review_question_proposal(id, accept, seen_updated_at)` (admin) aceita ou recusa.
  - `inSharedBank` (`model.ts`): "banco compartilhado" = sem dono e, se inédita, aprovada (inclui `community`). Só
    essas têm fórum.
  - **O gabarito não é legível pela API antes de responder**: `answer` e `explanation` ficam fora do `grant select`.
    `question_answer_key(ids)` devolve gabarito e explicação só das questões que a pessoa já respondeu (ou dela, ou
    de prova que ela está conferindo, ou para o admin). Por isso consultas em `questions` listam as colunas, nunca
    `select *`, e contagem embutida (`questions ( count )`) não funciona: o PostgREST pede `select` na tabela
    toda. Para contar questões por prova use `prior_exam_question_counts(ids)`.
- `question_stats`: números anônimos por questão (primeiras respostas, acertos de primeira, marcadas como difícil),
  mantidos por triggers. Desmarcar "difícil" só diminui uma contagem que existe: ao apagar uma conta, as questões
  próprias e as marcas somem juntas, e o gatilho não pode tentar criar estatística de questão apagada (era o que
  fazia a exclusão de conta falhar).
- Bucket privado `provas`: PDFs em `<id de quem enviou>/…`. Quem enviou lê sempre; os outros, quando a prova
  aparece para eles (RLS de `prior_exams`). `booklet_path` e `answer_key_path` só aceitam a pasta de quem grava
  (gatilho `paths_in_own_folder`, migration `20261227130000`; admin e servidor livres). Quem enviou apaga o próprio arquivo só enquanto nenhuma prova
  **publicada** aponta para ele. Arquivo sem prova apontando para ele é apagado pela limpeza diária
  (`orphan_uploads`). Na exclusão de conta, provas em conferência e seus arquivos saem; as publicadas ficam.

**Privado (de cada pessoa)**

- `question_answers`: `question_id`, `list_id`, `choice`. O trigger `grade_answer` corrige (`correct`, nulo em
  anulada) e marca `first_attempt` (a primeira resposta dessa pessoa a essa questão, para sempre). Ninguém manda
  `correct`: a coluna não tem `grant`. "Zerar a lista" preenche `cleared_at`, sem apagar o histórico.
  Respostas de simulado entram aqui ao finalizar (`finish_mock_exam`); ver [../mocks/README.md](../mocks/README.md).
- `question_marks`: difícil, revisar, favorita e anotação.
- `question_lists` e `question_list_items` (só entram questões que a pessoa vê); `saved_filters`.
- `question_reports`: denúncia de questão ruim; sai do Desempenho de quem denunciou e vai para o admin, que a revisa
  em `/admin/moderacao?aba=questoes` ([../forum/moderation.md](../forum/moderation.md)). `accepted` (migration
  `20261227120000`): o admin aceita (sai do ranking de todos) ou dispensa; quem denunciou só retira denúncia aberta.
- `saved_doubts` (migration `20261224140000_ai_materials_questions.sql`): `question_id`, `question` (o que a pessoa
  perguntou), `answer` (resposta da IA), `created_at`. Só o dono lê, grava e apaga; ninguém edita. Ver
  [doubts.md](doubts.md).
- `schedule_blocks.list_id`: a lista de questões do bloco ("Resolver 10 questões").
- `profiles.ranking_opt_out`.

**Funções de leitura** (rodam como quem chama; o RLS decide o que existe):

- `search_questions(f jsonb, page_size, page_offset)`: ids do banco na ordem de exibição + `total`. Chaves em
  [bank.md](bank.md); `statuses` padrão só `valid`; `scope_banca` é o recorte da aba do concurso.
- `error_notebook()`: questões que a pessoa errou, com quantas vezes e se ainda está pendente.
- `review_ineditas(question_ids, approve)` (`security definer`, só admin): aprova ou recusa inéditas pendentes; devolve
  quantas mudaram.
- `prior_exam_question_counts(ids)`: questões por prova.

**Ranking** (pedido do dono, ver [../../status.md](../../status.md)): `ranking(kind, max_rows, min_answers)` com
`kind` = `accuracy` (% de acerto, mínimo de 10 respostas na temporada; o padrão 20 da
função não é usado, a página passa `RANKING_MIN_ANSWERS`) ou `answered` (questões resolvidas). Conta só
a primeira tentativa, sem anuladas, sem questões com denúncia aceita pelo admin e sem inéditas não aprovadas.
Temporadas de 2 meses (jan–fev, mar–abr…, horário de Brasília): `ranking_season()` dá início e fim, para a contagem regressiva. Quem saiu não aparece para os
outros, mas recebe a própria linha (`listed = false`). Não expõe o id de ninguém.

## Navegação

"Questões" está no menu geral e no menu do concurso; no celular, dentro do concurso, a barra é Hoje, Materiais,
Questões, Mais e Início (Cronograma foi para "Mais"). Ver [../ui/navigation.md](../ui/navigation.md).

## Testes

- `tests/integration/rls-questions.test.ts`: prova em conferência fica com quem enviou (inclusive o PDF); ninguém
  pendura questão na prova alheia; `answer` não sai por `select`; publicada aparece para todos e só o admin edita;
  PDF publicado não é apagado nem por quem enviou; banca escondida some; gabarito só depois de responder; correção
  pelo servidor, sem forjar `correct`; C/E em certo/errado; números anônimos; marcações e listas privadas; ranking
  com saída e denúncia; busca e caderno de erros; exclusão de conta com questão própria marcada.
- `src/lib/questions/model.test.ts`: filtros, Markdown escapado, títulos de seção, contagem, gabarito por número.
- `src/lib/questions/profile.test.ts`, `similarity.test.ts`, `inedita-prompts.test.ts`,
  `tests/integration/ineditas.test.ts` e `inedita-review.test.ts`: perfil da banca, inéditas e a revisão delas, ver
  [banca_profile.md](banca_profile.md) e [ineditas.md](ineditas.md).
- `src/lib/questions/doubts-model.test.ts` e `tests/integration/rls-doubts.test.ts`: dúvidas com a IA, ver
  [doubts.md](doubts.md).
- `src/lib/questions/ai-classify.test.ts` e `tests/integration/ai-classify.test.ts`: classificação com IA, ver
  [ai_classification.md](ai_classification.md).
- `src/lib/prior-search/*.test.ts`: `robots.txt`, guarda contra endereço privado, PDF e limite de tamanho, termos
  da busca diária; ver [prior_search.md](prior_search.md).
- `scripts/smoke.mjs`: questão própria, caderno de erros, aba do concurso com lista no cronograma, envio e
  conferência de prova real, ranking.
- Extração: ver [extraction.md](extraction.md).

## Limitações

- Busca de provas na web não testada ao vivo (plano gratuito do Gemini sem busca); busca diária só com a PCI
  autorizada e ainda sem cron; avisos na etapa 8. Ver [prior_search.md](prior_search.md).
- OCR de PDF digitalizado ainda não existe. As denúncias e as questões propostas ao banco são revisadas em
  `/admin/moderacao` ([../forum/moderation.md](../forum/moderation.md)).
- Simulado a partir do filtro, na etapa 6.
