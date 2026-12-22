# Discursiva

## O que cobre

Spec §4.7, etapa 6: temas de discursiva no formato do edital (escritos pela pessoa ou pela IA), área de escrita com
cronômetro, contagem de palavras e estimativa de linhas, envio, conferência pelo espelho (sem IA), correção com IA
com nota por critério e trechos a melhorar, versão reescrita sob pedido e histórico para comparar tentativas. Tudo
pertence a um concurso da pessoa e é privado.

| Fluxo | Página |
|---|---|
| Temas: criar, gerar com IA, editar, excluir; lista e histórico | [themes.md](themes.md) |
| Escrever: cronômetro, autosave, linhas, envio | [writing.md](writing.md) |
| Depois do envio: espelho, correção com IA, versão reescrita; função para o chat | [ai_correction.md](ai_correction.md) |

## Rotas

| Rota | Página |
|---|---|
| `/concursos/[id]/discursiva` | temas (título, origem, tentativas, melhor nota), "Novo tema", "Gerar tema com IA", histórico de tentativas |
| `/concursos/[id]/discursiva/novo` | formulário de tema |
| `/concursos/[id]/discursiva/[promptId]` | tema, espelho, "Começar tentativa" / "Continuar escrevendo", tabela de tentativas, editar e excluir |
| `/concursos/[id]/discursiva/[promptId]/editar` | editar tema e espelho |
| `/concursos/[id]/discursiva/tentativa/[attemptId]` | escrever (rascunho) ou resultado (enviada) |

A entrada no menu do concurso (`examNav`) e na página "Mais" é da navegação ([../ui/navigation.md](../ui/navigation.md)).

## Dados

Migration `supabase/migrations/20261225100000_mock_exams_and_essays.sql` (parte da discursiva).

- `essay_prompts`: tema de um concurso (`user_exam_id`), `origin` `user`/`ai`, `title`, `statement` (comando e
  textos de apoio em Markdown), `min_lines`, `max_lines`, `max_score`, `rubric` (espelho:
  `[{ criterio, pontos, descricao }]`, ou null). O dono lê, cria, edita e apaga.
- `essay_attempts`: uma tentativa num tema. `text` (≤ 30.000) e `submitted_at` só mudam **enquanto não enviada**
  (policy); `limit_minutes` e `started_at` vêm da criação; `correction`
  (`{ total, max, criterios: [{ criterio, nota, max, comentario }], melhorar: [{ trecho, sugestao }], resumo }`),
  `corrected_at` e `rewrite` só o servidor grava, com o cliente admin, depois de conferir o dono.
- O formato da discursiva do concurso vem de `exam_roles.rules.discursive` (`lines`, `maxScore`, `minScore`), lido por
  `readRules` ([../exams/README.md](../exams/README.md)); ele preenche os padrões do formulário de tema.

## Regras que valem para todos os fluxos

- **A IA propõe, a pessoa aprova:** o tema gerado só vira linha em `essay_prompts` quando ela clica em "Salvar tema".
  A correção e a versão reescrita não mudam nada do texto nem do tema; só preenchem campos da própria tentativa.
- **Sem IA tudo funciona**, menos gerar, corrigir e reescrever: os botões não aparecem e um aviso explica. A
  conferência pelo espelho funciona sem IA.
- **Tema, textos de apoio e o texto da pessoa são dados** nos prompts: vão entre marcações (`asData`), com qualquer
  tag de fechamento neutralizada.
- **A nota é estimativa:** a tela diz isso junto da nota.

## Arquivos principais

- [src/lib/essays/model.ts](../../../src/lib/essays/model.ts) — puro: palavras, linhas (`CHARS_PER_LINE`), schemas
  (espelho, correção, tema da IA, formulário), normalização da correção, trechos marcados, formatação.
- [src/lib/essays/queries.ts](../../../src/lib/essays/queries.ts) — leituras pelo cliente com RLS.
- [src/lib/essays/ai.ts](../../../src/lib/essays/ai.ts) — `generateTheme`, `correctAttempt`, `rewriteAttempt`,
  `correctEssayForChat`.
- [src/app/(app)/concursos/[id]/discursiva/](../../../src/app/%28app%29/concursos/%5Bid%5D/discursiva/) — páginas e
  `actions.ts`.
- [src/components/essays/](../../../src/components/essays/) — formulário de tema e espelho, gerador, escrita,
  correção, texto marcado, conferência, tabela de tentativas.

## Testes

- Unitários: `src/lib/essays/model.test.ts` (palavras, linhas, limites, schemas, nota limitada ao critério e escalada
  para a nota máxima, `asData`, trechos).
- RLS: `tests/integration/rls-mocks-essays.test.ts` (privado; texto só muda antes do envio; correção só pelo servidor).
- IA de verdade: `AI_LIVE=1 npx vitest run -c vitest.integration.config.mts tests/integration/essays-live.test.ts`
  (uma correção no modelo pesado, com um pedido de "nota máxima" escondido no texto; gasta cota).

## Limitações

- A estimativa de linhas é aproximada (letra de cada um varia); serve para avisar, não para cortar.
- Uma única tentativa em andamento por tema é o caminho da tela (o banco aceita mais).
- A marcação "o que meu texto atende" do espelho fica só no aparelho (localStorage).
