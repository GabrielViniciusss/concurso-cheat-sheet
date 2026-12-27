# Fórum e moderação

## O que cobre

Spec §4.9 (etapa 8), mais "publicar a dúvida no fórum" de §4.5 e a revisão das questões reportadas. Dois fóruns
compartilhados entre todas as contas:

- **Fórum da questão**: a mesma discussão para todo mundo que resolve aquela questão, em qualquer concurso. Só questões
  do banco compartilhado (`owner_id` nulo) têm fórum. Fica escondido até a pessoa responder, com "Mostrar mesmo assim".
- **Fórum do concurso**: tópicos sobre um concurso **do catálogo** (`exams.is_public`), com filtro por cargo.

Nos dois: publicar em Markdown (com pré-visualização), responder, marcar como útil, editar e apagar o que é seu,
denunciar, citar questão ou material colando o endereço, ordenar por mais úteis ou recentes. O administrador oculta,
mostra, fixa, apaga de vez e bloqueia quem abusar, em `/admin/moderacao` ou direto na publicação.

| Fluxo | Página |
|---|---|
| Fórum da questão: escondido até responder, publicações, respostas, útil, editar, apagar, denunciar | [question_forum.md](question_forum.md) |
| Fórum do concurso: tópicos, filtro por cargo, novo tópico, página do tópico | [exam_forum.md](exam_forum.md) |
| Publicar uma dúvida salva no fórum da questão, com a marca "resposta da IA" | [publish_doubt.md](publish_doubt.md) |
| Moderação: denúncias do fórum, publicações ocultas, bloqueios, questões reportadas | [moderation.md](moderation.md) |

## Rotas

| Rota | O que é |
|---|---|
| `/questoes/[id]/forum` | fórum da questão (`?ordem=uteis|recentes`, `?mostrar=1` para ver antes de responder); entrada "Fórum (N)" em `/questoes/[id]` |
| `/concursos/[id]/forum` | tópicos do concurso (`?cargo=<id do cargo>|todos`, `?ordem=recentes|uteis`) |
| `/concursos/[id]/forum/novo` | novo tópico (título, cargo opcional, texto) |
| `/forum/[postId]` | página do tópico, global (o aviso de resposta aponta para cá); id de resposta ou de publicação de questão redireciona para o lugar certo |
| `/admin/moderacao` | só admin (404 para os demais): `?aba=forum|questoes|ocultas|bloqueios` |

Âncoras: cada publicação tem `id="p-<id>"`. O aviso de resposta (trigger `forum_posts_after_insert`) usa
`/questoes/<questão>/forum#p-<id>` ou `/forum/<raiz>#p-<id>`; `postHref` em `src/lib/forum/model.ts` gera os mesmos
endereços (testado em `tests/integration/forum-flow.test.ts`).

## Dados

Migrations `supabase/migrations/20261227100000_forum_sharing_notifications.sql` e
`20261227100100_forum_service_role_moderates.sql`.

- `forum_posts`: alvo `question_id` **ou** `exam_id` (nunca os dois); `parent_id` para resposta (um nível só: resposta
  a uma resposta vai para a mesma raiz, por trigger, que também copia alvo e cargo e apaga o título); `title` (3–200,
  obrigatório na raiz de um tópico de concurso); `role_id` (cargo, só em tópico de concurso); `body` (Markdown, até
  10.000); `ai_answer` (marca "Resposta da IA": só o servidor grava, no fluxo de [publish_doubt.md](publish_doubt.md), sem `grant` para `authenticated` desde `20261229100300`); `status` (`visible`/`hidden`) e `pinned` só o admin muda (trigger); `useful_count` e
  `reply_count` mantidos por trigger; `edited_at` (o autor editou título ou texto); `deleted_at` (o autor apagou: o
  trigger esvazia o texto e o título vira "Publicação apagada").
  - Lê: quem tem login, as visíveis; o autor e o admin também as ocultas.
  - Insere: quem não está em `forum_blocks`, só em questão do banco compartilhado ou concurso do catálogo; no máximo 5
    publicações por minuto (o trigger levanta erro com `hint = 'rate_limited'`, mostrado como "Muitas publicações
    seguidas; espere um minuto.").
  - Atualiza: o autor (título, texto, `deleted_at`) e o admin; apaga de vez: só o admin.
- `forum_votes` (`post_id`, `user_id`): "útil", uma vez por pessoa, nunca na própria publicação nem em oculta/apagada.
  Cada pessoa lê só os próprios votos.
- `forum_reports` (`post_id`, `reason` 3–1000, `resolved_at`): uma denúncia por pessoa e publicação; quem denunciou e o
  admin leem; só o admin resolve.
- `forum_blocks` (`user_id`, `reason`, `blocked_by`): quem está aqui lê, mas não publica. Só o admin bloqueia e
  desbloqueia.
- Nomes: `display_names(user_ids)` devolve só o nome de exibição; o e-mail nunca aparece.
- `forum_thread_page(target_question, target_exam, role_filter, sort, page_size, page_offset)` (migration
  `20261229100400`): uma página de discussões (raízes) de um fórum de questão **ou** de concurso (exatamente um alvo;
  com os dois ou nenhum, nada), já na ordem da tela, com `last_activity` e `total` (de todas as páginas). Roda como
  quem chama (RLS: oculta só para o autor e o admin). Filtro de cargo: os tópicos do cargo e os sem cargo.
- `notifications` (`kind = 'forum_reply'`): resposta a uma publicação sua; ver [../notifications/](../notifications/).

## Regras que valem para tudo

- **Conteúdo seguro:** o Markdown passa por `ForumMarkdown` (`src/components/forum/forum-markdown.tsx`): HTML do texto
  nunca é renderizado (o react-markdown escapa), links `javascript:` caem no filtro de URL do react-markdown, imagens
  viram link (nada carrega de fora) e links externos abrem em outra aba com `rel="noopener noreferrer nofollow ugc"`.
- **Citar:** um endereço `/questoes/<id>` ou `/materiais/<id>` colado no texto vira o link "Questão citada" / "Material
  citado" (plugin `remarkCitations` + `citationSegments`). Sem incorporar a questão: quem não tem acesso ao material
  cai na página de "não encontrado".
- **Ordem:** fixadas primeiro; "Mais úteis" por `useful_count` (empate pela atividade mais recente); "Recentes" pela
  última atividade (última resposta ou a própria publicação). Padrão: mais úteis no fórum da questão, recentes no do
  concurso. A ordem e o filtro de cargo são feitos no banco (`forum_thread_page`), uma página de cada vez.
- **Páginas:** 50 discussões ou tópicos por vez (`FORUM_PAGE_SIZE`). Embaixo da lista, "Mostrando X de Y" e
  **Carregar mais N**, um link para `?pagina=<N+1>` (a página mostra as N primeiras páginas de uma vez, até 40 =
  2000; `parsePages`), então ordem, cargo e recarregar continuam valendo. O título do fórum da questão conta o total.
- Apagada pelo autor: a raiz continua enquanto tiver respostas não apagadas ("Publicação apagada por quem escreveu");
  sem respostas, some da lista.
- Oculta pela moderação: some para os outros; o autor vê com o aviso "Só você vê esta publicação"; o admin vê com o
  selo "Oculta pela moderação". Não aceita respostas nem votos.
- Bloqueado: as actions checam `forum_blocks` antes e mostram "Sua conta está bloqueada no fórum…"; o RLS também barra.
- Toda action chama `requireUser()` de novo; as de moderação conferem `isAdmin` e o banco confere `is_admin()`.
- Conteúdo do fórum é dado, não instrução, se a IA um dia o ler (nenhum fluxo de IA lê o fórum hoje).

## Arquivos

- `src/lib/forum/model.ts` (puro: árvore, ordem, filtro por cargo, páginas, resumo, endereços, mensagens de erro,
  citações, texto da dúvida), `schemas.ts` (zod), `queries.ts` (leituras com nomes e votos), `moderation.ts` (leituras do admin).
- `src/components/forum/`: `thread.tsx` (publicação, respostas, útil, editar, apagar, denunciar, ações do admin),
  `post-forms.tsx` (nova publicação, novo tópico, publicar dúvida), `forum-editor.tsx` (Markdown com aba "Ver"),
  `forum-markdown.tsx`, `forum-bits.tsx` (ordem, "Carregar mais", skeleton), `anchor-recovery.tsx` (link para uma
  publicação de uma discussão que não está nas páginas carregadas), `block-form.tsx`.
- Actions: [src/app/(app)/forum/actions.ts](../../../src/app/%28app%29/forum/actions.ts) e
  [src/app/(app)/admin/moderacao/actions.ts](../../../src/app/%28app%29/admin/moderacao/actions.ts).

## Testes

- `src/lib/forum/model.test.ts`: árvore (resposta sem raiz, raiz apagada), ordem com fixadas, filtro por cargo,
  páginas (`parsePages`, `withFocus`, `inIdOrder`, `moreLabel`), resumo,
  endereços iguais aos do aviso, mensagens de erro (limite por minuto), citações, texto da dúvida.
- `tests/integration/rls-forum-sharing.test.ts`: concurso do catálogo sim, privado não, sem sessão não; aviso de
  resposta só para o autor; só o autor edita, só o admin oculta; útil uma vez e nunca no próprio; limite por minuto e
  bloqueio; apagar mantém a conversa.
- `tests/integration/forum-flow.test.ts`: publicar dúvida salva com a marca da IA (e recusa em questão privada), a
  marca recusada numa publicação comum, aviso com o endereço do fórum da questão, `hint = 'rate_limited'` virando a
  mensagem da tela, nomes sem e-mail.
- `tests/integration/forum-pagination.test.ts`: `forum_thread_page` com fixada primeiro, ordem por atividade e por
  útil, raiz apagada com e sem resposta viva, página e total, oculta só para o autor, filtro de cargo com os tópicos
  gerais, um alvo só.

## Limitações

- Sem busca dentro do fórum. Na página de um tópico (`/forum/[postId]`), até 500 respostas.
- Com a página aberta, discussões novas mudam a ordem; "Carregar mais" refaz a lista inteira, sem repetir nem pular.
- Citar não mostra o título da questão ou do material, só o link.
- A pessoa bloqueada não é avisada do bloqueio até tentar publicar.
- Editar uma publicação que veio de dúvida salva mantém a marca "resposta da IA" (o texto pode ser revisado antes e
  depois de publicar).
