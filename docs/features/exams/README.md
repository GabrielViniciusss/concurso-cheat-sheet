# Concursos

## O que cobre

O concurso é o centro do site (regra 1 do produto). Esta área cobre o **catálogo** (concurso, cargo, tópicos do
edital, regras da prova, compartilhado) e o **meu concurso** (a ligação privada de uma pessoa com um concurso e um
cargo). Tudo o que vier depois (cronograma, "Hoje", questões, chat) pendura no `user_exams.id`, que é o `[id]` das
URLs `/concursos/[id]/…`.

| Fluxo | Página |
|---|---|
| Cadastrar, editar e excluir um concurso na mão | [manage_exam.md](manage_exam.md) |
| Conteúdo programático, regras da prova e cobertura | [edital.md](edital.md) |
| Ler o edital com IA e criar o concurso | [edital_reading.md](edital_reading.md) |
| Publicar pelo admin e cópias privadas de um concurso do catálogo | [publish_and_duplicates.md](publish_and_duplicates.md) |

## Rotas

| Rota | O que é |
|---|---|
| `/inicio` | lista dos meus concursos (ordenados pela data da prova) ou estado vazio |
| `/concursos/novo` | ler o edital com IA (se configurada) ou cadastro na mão; `?radar=<id>` pré-preenche com um item do Radar ([../radar/radar_page.md](../radar/radar_page.md)) |
| `/concursos/novo/edital/[jobId]` | andamento da leitura, escolha do cargo e revisão ([edital_reading.md](edital_reading.md)) |
| `/concursos/[id]` | "Hoje" do cronograma ([../schedule/](../schedule/README.md)) |
| `/concursos/[id]/sobre` | sobre o concurso: edital, materiais, prova, datas, botões de editar e PDF; para quem criou um concurso privado, "Sugerir para o catálogo" ([../radar/catalog_requests.md](../radar/catalog_requests.md)) e, se o catálogo já tem o mesmo concurso, a seção `#catalogo` com "Entrar no do catálogo" ([publish_and_duplicates.md](publish_and_duplicates.md)) |
| `/admin/concursos` | só admin: concursos privados de todas as contas, duplicados agrupados, "Publicar" e "Avisar para entrar no do catálogo" ([publish_and_duplicates.md](publish_and_duplicates.md)) |
| `/concursos/[id]/mais` | menu "Mais" do celular |
| `/concursos/[id]/cronograma…` | ver [../schedule/](../schedule/README.md) |
| `/concursos/[id]/edital` | conteúdo programático com cobertura e regras; `?editar=conteudo`, `?editar=regras`, `?cobertura=sem-material` |
| `/concursos/[id]/editar` | dados do concurso e do cargo, troca do edital em PDF, exclusão |
| `/concursos/[id]/materiais` (e `/adicionar`) | ver [../materials/](../materials/README.md) |
| `/concursos/[id]/chat` | chat do concurso ([../ai/chat.md](../ai/chat.md)) |

`[id]` é o `user_exams.id`. Um id de outra pessoa ou inexistente dá 404 (`getMyExam` devolve `null` e a página
chama `notFound()`).

## Dados

Migration `supabase/migrations/20261221100000_exams_and_materials.sql`.

- `bancas` (compartilhada): `name` único sem diferenciar maiúsculas. Usuário não insere direto: `ensure_banca(name)`
  acha ou cria.
- `exams` (catálogo): `title`, `organization`, `banca_id`, `official_url`, `edital_path` (bucket `editais`),
  `edital_sha256` (do PDF lido pela IA, para reaproveitar o catálogo), `edital_version`, `registration_end`, `exam_date`, `is_public`, `created_by`.
- `exam_roles` (cargo): `name`, `vacancies`, `salary` (texto livre), `rules` (`jsonb`, formato em
  [src/lib/exams/rules.ts](../../../src/lib/exams/rules.ts)), `position`.
- `edital_topics`: `role_id`, `discipline` (matéria), `text`, `position`. A ligação com a lista comum de assuntos
  entra na etapa 4.
- `user_exams` (meu concurso, privado): `user_id`, `exam_id`, `role_id` (chave composta garante que o cargo é do
  mesmo concurso), `preferences` (`jsonb`, preferências de estudo: formato em [../schedule/README.md](../schedule/README.md#dados)). Único por (usuário, cargo).
- Funções: `can_read_exam(id)`, `can_edit_exam(id)`, `role_exam(role_id)` (security definer, usadas nas policies).
- Duplicados (migration `20261228100000_catalog_duplicates.sql`, [publish_and_duplicates.md](publish_and_duplicates.md)):
  `match_text(texto)` e `exam_match_key(título, órgão)` (imutáveis: minúsculas, sem acentos, espaços colapsados; índice
  de expressão nos públicos), `catalog_matches(exam)` (security invoker: públicos parecidos com um privado que quem
  chama lê) e `admin_private_exams()` (security definer, vazio para quem não é admin: privados com cargos, pessoas,
  pedido pendente, concurso do catálogo parecido e se o aviso já foi).
- Bucket `editais` (privado, só PDF, 50 MB): arquivo em `<id de quem enviou>/<uuid>.pdf`. Lê quem enviou ou quem
  pode ler um concurso que aponta para o arquivo. Por isso `edital_path` só aceita a pasta de quem grava: o gatilho
  `paths_in_own_folder` (migration `20261227130000`) recusa (42501) outro caminho para quem não é admin; antes, uma
  linha própria apontando para o arquivo de outra pessoa abria esse arquivo.

## Regras gerais

- **Concurso cadastrado na mão é privado de quem criou** (`is_public = false`) até um administrador publicar (a
  pessoa sugere em "Sobre o concurso", o admin aprova em `/radar/pedidos` ou publica direto em `/admin/concursos`;
  [../radar/catalog_requests.md](../radar/catalog_requests.md), [publish_and_duplicates.md](publish_and_duplicates.md)):
  [../../decisions/0006-concurso-manual-privado.md](../../decisions/0006-concurso-manual-privado.md). Público, só o
  admin edita; o usuário vê e entra nele.
- `canEdit` (no `MyExam`) = admin, ou criador com o concurso ainda privado. A interface esconde os botões de edição
  quando é falso, e as actions e o RLS recusam de novo.
- Datas sem hora (`date`) são dias do calendário; "faltam N dias" usa o fuso do usuário
  ([src/lib/dates.ts](../../../src/lib/dates.ts)).

## Arquivos principais

- [src/lib/exams/](../../../src/lib/exams/): `queries.ts` (`listMyExams`, `getMyExam`, `getTopics`), `schemas.ts`,
  `rules.ts`, `topics.ts`, `catalog.ts` (`publishExam`, `catalogMatches`), `duplicates.ts` (agrupamento puro).
- [src/app/(app)/concursos/](../../../src/app/%28app%29/concursos/): `actions.ts`, `exam-form.tsx`, `novo/`, `[id]/`
  (layout com cabeçalho e contagem regressiva, "Hoje", sobre, edital, editar, materiais, cronograma, mais).

## Testes

- `tests/integration/rls-exams-materials.test.ts`: privado até publicar, outra conta não lê nem entra, público só
  admin edita, banca reaproveitada, edital compartilhado só via concurso visível.
- `src/lib/exams/exams.test.ts`: regras (formulário → número, desconto), diff de tópicos, datas no fuso.
- `src/lib/exams/duplicates.test.ts` e `tests/integration/catalog-duplicates.test.ts`: duplicados, publicar e avisar
  ([publish_and_duplicates.md](publish_and_duplicates.md#testes)).
- `scripts/smoke.mjs`: cadastro com PDF, conteúdo, regras, exclusão mantendo materiais.
