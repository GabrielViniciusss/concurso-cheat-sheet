# Materiais

## O que cobre

A biblioteca privada de cada pessoa: textos em Markdown, PDFs, links e anotações. Um material é um só, mesmo ligado
a vários concursos (editar vale para todos); para divergir num concurso, faz-se uma cópia adaptada. Materiais ligam a
tópicos do edital, opcionalmente a seções exatas, e isso alimenta a cobertura e as leituras do cronograma
(ao montar pelo edital e ao marcar tópicos num bloco).

| Fluxo | Página |
|---|---|
| Biblioteca e materiais de um concurso | [library.md](library.md) |
| Leitor (índice numerado, tabelas, código, fórmulas, PDF) | [reader.md](reader.md) |
| Editor e histórico de versões | [versions.md](versions.md) |
| Ligações com concursos e tópicos (seções) | [links.md](links.md) |
| Cópia adaptada | [adapted_copy.md](adapted_copy.md) |
| Envio de PDF direto ao Storage | [pdf_upload.md](pdf_upload.md) |
| Materiais com IA e biblioteca comum | [ai_materials.md](ai_materials.md) |
| Compartilhar com amigos (ler, fazer a própria cópia), auditoria das consultas | [sharing.md](sharing.md) |

## Rotas

| Rota | O que é |
|---|---|
| `/materiais` | biblioteca: busca por título (`?q=`), filtro por tipo (`?tipo=`); seção "Compartilhados comigo" |
| `/materiais/novo?tipo=markdown\|pdf\|link\|note[&concurso=<id>]` | novo material (já ligado ao concurso, se vier) |
| `/materiais/[id]` | leitor e ações (com IA: melhorar, transformar anotação/PDF, propostas; compartilhar). Material de outra pessoa compartilhado comigo: só leitura, "Fazer minha cópia", "Sair do compartilhamento" |
| `/materiais/comum`, `/materiais/comum/[id]` | biblioteca comum (materiais da IA, de todos) |
| `/materiais/[id]/editar`, `/historico`, `/ligar` | editar, versões, ligações |
| `/concursos/[id]/materiais` e `/adicionar` | materiais do concurso; trazer da biblioteca |

## Dados

Migration `supabase/migrations/20261221100000_exams_and_materials.sql`.

- `materials`: `owner_id`, `kind` (`material_kind`), `title`, `content` (Markdown/nota/observação do link, até 500
  mil caracteres), `url`, `file_path` (bucket `materials`, sempre dentro da pasta do dono), `file_size`,
  `source_material_id` (origem da cópia), `ai_generated`, `reviewed`, `current_version`.
- `material_versions` (imutável): `version`, `content`, `author_kind` (`user`/`ai`). A versão 1 nasce por gatilho no
  insert; cada gravação passa por `save_material_version(id, content, author)`, que incrementa e grava na mesma
  transação.
- `user_exam_materials`: material ↔ meu concurso (N:N), só entre linhas do mesmo dono.
- `material_topics`: material ↔ tópico do edital, `sections` normalizado ("1, 3 a 5").
- Bucket `materials` (privado, só PDF, 50 MB), em `PRIVATE_BUCKETS`.
- `material_shares` (etapa 8, migration `20261227100000_forum_sharing_notifications.sql`): material ↔ conta que
  pode ler; quem recebe lê `materials` e `material_versions` daquele material ([sharing.md](sharing.md)).

## Regras gerais

- Tudo privado ao dono (RLS), menos o que ele compartilha com outra conta, que só lê ([sharing.md](sharing.md)):
  por isso toda lista "meus materiais" filtra `owner_id` e toda ação que muda ou liga usa `getOwnMaterial`. Exceção: a biblioteca comum, que todos leem e só
  o servidor escreve ([ai_materials.md](ai_materials.md)); a pessoa a usa por uma linha de ligação privada.
- Material gerado pela IA (etapa 5) nasce com `reviewed = false` e mostra "Gerado por IA, não revisado" até a pessoa
  marcar como revisado.
- Markdown nunca renderiza HTML cru (materiais são dados).

## Arquivos principais

- [src/lib/materials/](../../../src/lib/materials/): `queries.ts` (`getMaterial` com `isOwner`, `getOwnMaterial`,
  `materialPdfUrl`), `schemas.ts`, `sections.ts`, `sharing.ts` e `share-model.ts` (compartilhar).
- [src/components/materials/](../../../src/components/materials/): `markdown-view.tsx`, `markdown-editor.tsx`,
  `material-list.tsx`; [src/components/pdf-upload.tsx](../../../src/components/pdf-upload.tsx).
- [src/app/(app)/materiais/](../../../src/app/%28app%29/materiais/): `actions.ts` e páginas.

## Testes

- `tests/integration/rls-exams-materials.test.ts`: privacidade, versões (outra conta não lê nem grava), histórico
  imutável, ligações só com o que é seu, PDF fora da pasta recusado, Storage (outra conta não lê, não lista, não
  envia; só PDF).
- `src/lib/materials/sections.test.ts`: numeração de seções e listas "1, 3-5".
- `tests/integration/material-sharing.test.ts` e `src/lib/materials/share-model.test.ts`: compartilhar
  ([sharing.md](sharing.md)).
- `scripts/smoke.mjs`: criar, ligar com seções, editar, restaurar, copiar, enviar PDF, filtrar.
