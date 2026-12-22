# Depois do envio: espelho, correção com IA e versão reescrita

## O que faz

Mostra o texto enviado, deixa conferir pelo espelho sem IA e, com IA, corrige como a banca (nota por critério,
comentários, trechos a melhorar, resumo) e reescreve o texto sob pedido. A nota é sempre apresentada como estimativa.

## Onde

`/concursos/[id]/discursiva/tentativa/[attemptId]` com `submitted_at` preenchido (`maxDuration = 300`). Componentes
`marked-text.tsx`, `self-check.tsx`, `essay-ai.tsx`, `correction-view.tsx` em `src/components/essays/`; IA em
[src/lib/essays/ai.ts](../../../src/lib/essays/ai.ts).

## Fluxo

1. Topo: data de envio, tempo usado, palavras, linhas (com aviso fora dos limites).
2. **Seu texto** como foi escrito; depois da correção, os trechos citados ficam marcados e numerados, com link para a
   sugestão.
3. Ao lado (no computador): o tema (fechado) e **Confira pelo espelho**: os critérios como lista de marcar, com a
   soma dos pontos marcados (fica só no aparelho). Sem espelho, um link para escrever um.
4. **Corrigir com IA** (só com IA): `correctWithAi` → `correctAttempt(user, id)`; mensagem de espera enquanto roda.
   Pronto, a página recarrega com a correção: nota estimada (total, máximo, %), o aviso de estimativa, o resumo, a
   tabela de critérios com comentários e a lista de trechos a melhorar ("trecho não localizado" quando a citação não
   bate com o texto). **Corrigir de novo** refaz (gasta cota de novo).
5. **Versão reescrita:** sob pedido, `rewriteWithAi` → `rewriteAttempt`; depois fica num bloco "Ver versão reescrita
   pela IA".
6. Erros da IA (cota, fora do ar, formato) aparecem em português (`aiErrorMessage`) e não mexem em nada.

## Regras e detalhes

- `correctAttempt`: lê a tentativa pelo cliente com RLS (de outra pessoa não acha), exige enviada e com texto;
  modelo **pesado**, esforço `high`, até 24.000 tokens, `budgetMs` 250 s. Entrada: concurso, banca, cargo, tema e
  espelho entre marcações, limites de linhas e nota (do tema, senão das regras do concurso), palavras e linhas
  estimadas, e o texto em `<texto_da_pessoa>` (tags de fechamento neutralizadas). O prompt manda tratar pedidos dentro
  do texto como parte da resposta.
- Saída validada com `aiCorrectionSchema` e normalizada por `normalizeCorrection`: com espelho, um critério por item
  do espelho (mesma ordem, máximo = pontos do item, nota limitada a [0, máximo], critério faltando = 0); sem espelho, os
  critérios da IA, escalados para somar a nota máxima do tema quando houver. Total e máximo são recalculados.
- Grava `correction` e `corrected_at` com o cliente admin, filtrando por `id`, `user_id` e `submitted_at` não nulo.
- `rewriteAttempt`: modelo pesado, esforço `medium`, até 16.000 tokens, 250 s; usa a correção (se houver) e o limite de
  linhas; grava `rewrite` (≤ 30.000) do mesmo jeito.
- **Para o chat** (ferramenta "corrige minha discursiva"):

  ```ts
  correctEssayForChat(user: { id: string }, userExamId: string, attemptId?: string, options?: { budgetMs?: number })
    : Promise<
        | { ok: true; attemptId; promptTitle; total; max; summary; url; alreadyCorrected }
        | { ok: false; message }
      >
  ```

  Sem `attemptId`, pega a tentativa enviada e ainda sem correção mais recente do concurso. Já corrigida, devolve a
  correção salva sem chamar a IA. `summary` começa por "Nota estimada: X de Y."; `url` é a página da tentativa. Erros
  (nada a corrigir, cota, IA fora) voltam como `{ ok: false, message }` em português.

## Testes

- `model.test.ts`: `normalizeCorrection` (espelho, limite por critério, critério faltando, escala), `readCorrection`,
  `asData`, `findQuote`, `highlightSegments`.
- `tests/integration/essays-live.test.ts` (só com `AI_LIVE=1`): uma correção real com espelho de 4 critérios e um
  pedido de nota máxima escondido no texto; confere critérios, limites, nota abaixo do máximo, gravação e o caminho do
  chat sem nova chamada.

## Limitações

- A correção depende do modelo; no Gemini provisório o pesado pode cair para o leve quando está ocupado.
- A versão reescrita é uma por tentativa (pedir de novo não aparece na tela depois que existe).
