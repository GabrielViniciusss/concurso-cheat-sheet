# Temas de discursiva

## O que faz

Lista os temas de um concurso, cria um tema na mão (copiado de prova anterior ou escrito pela pessoa), pede um tema à
IA no formato do edital e mostra o histórico de tentativas de todos os temas.

## Onde

| Rota / componente | O que mostra |
|---|---|
| `/concursos/[id]/discursiva` | formato do edital, "Novo tema", "Gerar tema com IA" (`theme-generator.tsx`), lista de temas, histórico (últimas 20 tentativas) |
| `/concursos/[id]/discursiva/novo`, `…/[promptId]/editar` | `prompt-form.tsx` + `rubric-editor.tsx` |
| `/concursos/[id]/discursiva/[promptId]` | tema (Markdown), espelho, começar ou continuar, tentativas lado a lado (`attempts-table.tsx`), editar, excluir |

## Fluxo

1. **Novo tema:** título, comando e textos de apoio em Markdown (editor com pré-visualização), mínimo e máximo de
   linhas, nota máxima e o espelho (lista de critérios: nome, pontos, o que o corretor procura). O máximo de linhas e a
   nota vêm das regras do concurso (`rules.discursive`); a soma dos pontos aparece e avisa se difere da nota máxima.
   `createPrompt` valida com `promptFormSchema` e leva ao tema (`?aviso=tema-criado`).
2. **Gerar tema com IA** (só com `aiAvailable()`): "Sobre o quê?" opcional → `generateThemeAction` →
   `generateTheme(user, userExamId, pedido, evitar)`. A prévia mostra título, limites, enunciado e espelho, com
   **Salvar tema** (`saveAiTheme`, confere o JSON de novo com `aiThemeSchema` e grava com `origin = 'ai'`), **Gerar
   outro** (mesmo pedido; o título mostrado entra na lista de temas a evitar) e Fechar. Nada é gravado antes de salvar.
3. **Tema:** "Começar tentativa" com tempo limite opcional (1–600 min; o texto de ajuda lembra a duração da prova
   inteira, quando cadastrada) → `startAttempt` cria a tentativa e abre a escrita. Com uma tentativa em andamento,
   aparece "Continuar escrevendo" no lugar.
4. **Tentativas** do tema numa tabela: data (link), tempo usado (envio − início, e o limite), palavras, linhas,
   nota total e a nota de cada critério do espelho (sem espelho, os critérios que a IA criou). Rola para os lados no
   celular.
5. **Editar** troca título, comando, limites e espelho (as correções já feitas ficam como estavam). **Excluir** pede
   confirmação e apaga o tema com as tentativas.

## Regras e detalhes

- `generateTheme` usa o modelo **leve**, esforço `medium`, até 12.000 tokens e 120 s; o contexto tem concurso, órgão,
  banca, cargo, formato da discursiva e as matérias/tópicos do edital (até 8.000 caracteres), mais os títulos dos
  temas que a pessoa já tem. O pedido da pessoa vai como dado (`asData`). A resposta passa por `aiThemeSchema` e
  `normalizeTheme` (mínimo ≤ máximo; pontos do espelho escalados para somar a nota máxima).
- A página tem `maxDuration = 300`.
- Melhor nota da lista = maior porcentagem entre as tentativas corrigidas.

## Arquivos

`src/app/(app)/concursos/[id]/discursiva/page.tsx`, `novo/page.tsx`, `[promptId]/page.tsx`,
`[promptId]/editar/page.tsx`, `actions.ts`; `src/components/essays/prompt-form.tsx`, `rubric-editor.tsx`,
`rubric-list.tsx`, `theme-generator.tsx`, `attempts-table.tsx`, `start-attempt.tsx`; `src/lib/essays/`.

## Testes

`model.test.ts` (schemas do formulário e do tema da IA, normalização); RLS em `rls-mocks-essays.test.ts`.
