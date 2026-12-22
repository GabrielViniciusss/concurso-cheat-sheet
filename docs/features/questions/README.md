# Banco de questões e caderno de erros

## O que cobre

Spec §4.5, etapa 4: provas anteriores enviadas em PDF e extraídas **por código**, conferência antes de entrar no
banco, banco com filtros, listas, respostas, marcações, caderno de erros, ranking e o botão de questões nos blocos
do cronograma. Sem IA: a classificação (matéria, assunto, dificuldade) é manual e em lote; na etapa 5 a IA só
preenche a mesma classificação como sugestão.

Três origens de questão, sempre identificadas na tela:

- **original**: saiu de uma prova real (`prior_exam_id`), com banca, ano, órgão, cargo e número;
- **ai** (inédita): criada pela IA na etapa 5;
- **manual**: cadastrada à mão, **privada** de quem cadastrou (`owner_id`), que pode propor a entrada no banco.

| Fluxo | Página |
|---|---|
| Extração de prova e gabarito em PDF (por código) | [extraction.md](extraction.md) |
| Enviar prova, conferir, classificar em lote e publicar | [upload_and_review.md](upload_and_review.md) |
| Banco com filtros, aba do concurso, filtros salvos | [bank.md](bank.md) |
| Resolver, marcar, anotar, reportar; questões próprias | [solving.md](solving.md) |
| Listas, caderno de erros, questões no cronograma | [lists_and_errors.md](lists_and_errors.md) |
| Ranking por temporada | [ranking.md](ranking.md) |

## Rotas

| Rota | Página |
|---|---|
| `/questoes` | banco geral (abas: Banco, Listas, Caderno de erros, Provas, Ranking) |
| `/questoes/[id]`, `/questoes/[id]/editar`, `/questoes/nova` | questão; questão própria |
| `/questoes/listas`, `/questoes/listas/[id]` | listas |
| `/questoes/erros` | caderno de erros |
| `/questoes/provas`, `/questoes/provas/nova`, `/questoes/provas/[id]` | provas anteriores, envio, conferência |
| `/questoes/ranking` | ranking |
| `/concursos/[id]/questoes` | aba do concurso (matérias do edital, banca do concurso) |

Código: `src/lib/questions/` (`model.ts` puro: rótulos, filtros, Markdown escapado, contagem; `queries.ts`;
`import.ts` grava a extração; `schemas.ts`), `src/components/questions/`, `src/app/(app)/questoes/`.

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
  `proposed_at`, `search` (texto completo em português).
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
  aparece para eles (RLS de `prior_exams`). Quem enviou apaga o próprio arquivo só enquanto nenhuma prova
  **publicada** aponta para ele. Arquivo sem prova apontando para ele é apagado pela limpeza diária
  (`orphan_uploads`). Na exclusão de conta, provas em conferência e seus arquivos saem; as publicadas ficam.

**Privado (de cada pessoa)**

- `question_answers`: `question_id`, `list_id`, `choice`. O trigger `grade_answer` corrige (`correct`, nulo em
  anulada) e marca `first_attempt` (a primeira resposta dessa pessoa a essa questão, para sempre). Ninguém manda
  `correct`: a coluna não tem `grant`. "Zerar a lista" preenche `cleared_at`, sem apagar o histórico.
- `question_marks`: difícil, revisar, favorita e anotação.
- `question_lists` e `question_list_items` (só entram questões que a pessoa vê); `saved_filters`.
- `question_reports`: denúncia de questão ruim; sai dos números de quem denunciou e vai para o admin.
- `schedule_blocks.list_id`: a lista de questões do bloco ("Resolver 10 questões").
- `profiles.ranking_opt_out`.

**Funções de leitura** (rodam como quem chama; o RLS decide o que existe):

- `search_questions(f jsonb, page_size, page_offset)`: ids do banco na ordem de exibição + `total`. Chaves em
  [bank.md](bank.md); `statuses` padrão só `valid`; `scope_banca` é o recorte da aba do concurso.
- `error_notebook()`: questões que a pessoa errou, com quantas vezes e se ainda está pendente.
- `prior_exam_question_counts(ids)`: questões por prova.

**Ranking** (pedido do dono, ver [../../status.md](../../status.md)): `ranking(kind, max_rows, min_answers)` com
`kind` = `accuracy` (% de acerto, mínimo de 10 respostas na temporada; o padrão 20 da
função não é usado, a página passa `RANKING_MIN_ANSWERS`) ou `answered` (questões resolvidas). Conta só
a primeira tentativa, sem anuladas e sem questões que a pessoa denunciou. Temporadas de 2 meses (jan–fev, mar–abr…,
horário de Brasília): `ranking_season()` dá início e fim, para a contagem regressiva. Quem saiu não aparece para os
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
- `scripts/smoke.mjs`: questão própria, caderno de erros, aba do concurso com lista no cronograma, envio e
  conferência de prova real, ranking.
- Extração: ver [extraction.md](extraction.md).

## Limitações

- OCR de PDF digitalizado, revisão das questões propostas ao banco e das denúncias (etapa 8) ainda não existem.
- "Com dúvida salva" (filtro de situação) chega com as dúvidas da IA (etapa 5); simulado a partir do filtro, na
  etapa 6.
