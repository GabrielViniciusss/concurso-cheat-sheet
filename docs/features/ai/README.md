# IA

## O que cobre

A camada de IA do site (etapa 5, spec §4.6 e §6): provedor, cota, propostas, tarefas longas em etapas e o chat do
concurso. As funções que usam a IA ficam nas áreas delas (a leitura do edital, por exemplo, em
[../exams/edital_reading.md](../exams/edital_reading.md)).

| Fluxo | Página |
|---|---|
| Chat do concurso, com ferramentas e fontes | [chat.md](chat.md) |
| Propostas: pendente → aceita/recusada | [proposals.md](proposals.md) |
| Ler o edital com IA | [../exams/edital_reading.md](../exams/edital_reading.md) |
| Preparar com IA: materiais dos tópicos e cronograma | [prepare.md](prepare.md) |
| Materiais com IA e biblioteca comum | [../materials/ai_materials.md](../materials/ai_materials.md) |
| Tirar dúvida com a IA numa questão; dúvidas salvas | [../questions/doubts.md](../questions/doubts.md) |
| Classificar uma prova enviada (matéria, assunto, dificuldade, explicação, divergência) | [../questions/ai_classification.md](../questions/ai_classification.md) |
| Questões inéditas no estilo da banca (conferidas por código e por uma segunda chamada) | [../questions/ineditas.md](../questions/ineditas.md) |
| Discursiva: gerar tema com espelho, corrigir tentativa (nota estimada por critério), versão reescrita; correção pelo chat | [../essays/ai_correction.md](../essays/ai_correction.md), [../essays/themes.md](../essays/themes.md) |

## Regras gerais

- **Tudo passa por [src/lib/ai/](../../../src/lib/ai/)**; nada fora dele conhece o provedor. `AI_PROVIDER` escolhe o
  adaptador (`gemini` hoje, [../../decisions/0008-gemini-provisorio.md](../../decisions/0008-gemini-provisorio.md));
  `anthropic` sem adaptador conta como "não configurada". Modelos em `AI_MODEL_HEAVY` e `AI_MODEL_LIGHT`.
- **O site funciona sem IA** (regra 3): `aiAvailable()` decide se o botão ou o formulário aparece; sem IA a tela mostra
  um aviso e o caminho manual. Nenhuma página chama a IA para abrir.
- **A IA propõe, o usuário aprova** (regra 2): toda escrita vira linha em `ai_proposals` ([proposals.md](proposals.md)).
  A leitura do edital é a exceção que confirma a regra: ela só preenche um formulário que a pessoa confere e envia.
  A classificação de prova também: grava sugestões numa prova **em conferência**, que só entra no banco quando a
  pessoa confere e publica, e nunca troca o gabarito ([../questions/ai_classification.md](../questions/ai_classification.md)).
  As inéditas entram no banco compartilhado (não são dado do concurso de ninguém) depois de passar pela comparação
  por código e pela resolução sem gabarito, e só aparecem para os outros quando o admin aprova; até lá, só quem gerou
  as vê ([../questions/ineditas.md](../questions/ineditas.md)).
- **Edital, materiais e questões são dados, não instruções**: os prompts dizem isso e o texto vai marcado.
- **Cota em tokens** (entrada + saída) por pessoa e por mês, e um teto do site:
  `AI_USER_MONTHLY_TOKENS` (padrão 2 milhões) e `AI_GLOBAL_MONTHLY_TOKENS` (padrão 20 milhões). O mês é o de
  `America/Sao_Paulo`. Ao bater a cota, só a IA para ([../../decisions/0010-ia-cota-e-tarefas-em-etapas.md](../../decisions/0010-ia-cota-e-tarefas-em-etapas.md)).
  A pessoa vê quanto usou em `/conta` e no chat.
- **Falhas:** cada modelo tem 2 tentativas com espera; o modelo pesado cai para o leve se não responder. O tempo total
  de uma chamada (`budgetMs`) fica abaixo do `maxDuration` da rota. Erros viram `AiError` com mensagem em português
  ([errors.ts](../../../src/lib/ai/errors.ts)).

## API interna ([src/lib/ai/index.ts](../../../src/lib/ai/index.ts))

| Função | Para quê |
|---|---|
| `callAi(options)` | uma chamada: confere a cota, tenta, cai para o modelo leve, registra o uso |
| `generateJson(schema, options)` | resposta em JSON validada com zod (o provedor recebe só a forma do schema: `jsonSchemaOf` tira limites que o Gemini recusa) |
| `runWithTools({ runTool, maxRounds })` | laço de ferramentas; `budgetMs` vale para todas as rodadas e a última vai sem ferramentas |
| `aiAvailable()` | há provedor e modelos configurados |

Conversa neutra de provedor: `AiTurn` (`user`, `assistant` com `toolCalls` e `raw`, `tool` com resultados), em
[types.ts](../../../src/lib/ai/types.ts). O adaptador do Gemini devolve o `raw` do modelo para ser repetido igual na
rodada seguinte (assinaturas de pensamento).

## Dados

Migrations `20261224100000_ai_core.sql`, `20261224110000_edital_readings.sql`, `20261224120000_orphan_uploads_jobs.sql`
e `20261224130000_chat.sql`.

- `ai_usage` (pessoa × mês: pedidos, tokens de entrada e saída): o dono só lê; escrita só pela função
  `record_ai_usage` (security definer, só `service_role`), que também soma em `ai_usage_global` (só `service_role`).
- `ai_proposals`: `kind`, `title`, `summary`, `payload` (jsonb), `status` (`pending`/`accepted`/`rejected`), `result`,
  `decided_at`. Privada; o usuário insere e decide as próprias.
- `ai_jobs`: tarefa longa em etapas (`kind`, `status` `running`/`done`/`failed`, `step`, `total_steps`, `state` jsonb,
  `error`). Privada: o dono **só lê e apaga**. Inserir e alterar é só pelo servidor, com `insertJob`/`updateJob` de
  [src/lib/ai/jobs.ts](../../../src/lib/ai/jobs.ts) (service role, sempre com o `user_id` de quem chama), porque o
  `state` guia escritas do servidor em dados compartilhados (migration `20261227110000`). Tarefa nova usa esse módulo.
  Tarefas paradas há mais de 30 dias são apagadas pela limpeza diária (`delete_stale_ai_jobs`).
- `edital_readings`: cache da leitura por SHA-256 do PDF (só `service_role`), ver
  [../exams/edital_reading.md](../exams/edital_reading.md).
- `chat_messages`: mensagens do chat de um concurso, ver [chat.md](chat.md).

## Arquivos principais

- [src/lib/ai/](../../../src/lib/ai/): `index.ts`, `gemini.ts` (adaptador REST), `usage.ts` (cota), `config.ts`,
  `errors.ts`, `format.ts` (tokens em português), `tasks/` (tarefas: leitura do edital).
- [src/lib/proposals/](../../../src/lib/proposals/): tipos de proposta e aplicação.
- [src/lib/chat/](../../../src/lib/chat/): contexto, ferramentas e envio.

## Testes

- Unitários: `src/lib/ai/*.test.ts` (adaptador do Gemini com `fetch` falso, schema simplificado, formatação),
  `src/lib/materials/append-only.test.ts`, `src/lib/materials/search.test.ts`.
- Integração: `tests/integration/rls-ai.test.ts` (cota só pela função, propostas e tarefas privadas).
  `tests/integration/ai-live.test.ts` chama a IA de verdade: roda só com `AI_LIVE=1` (e a leitura do edital com
  `AI_LIVE_EDITAL=1`), gasta cota.
- Navegador: `node scripts/smoke-ai.mjs` (lê o edital, cria o concurso, pede um cronograma no chat e aceita).

## Limitações

- Só o adaptador do Gemini existe; o da Anthropic entra quando houver chave
  ([../../setup/anthropic.md](../../setup/anthropic.md)).
- No Gemini gratuito o modelo pesado vive sobrecarregado (503) e lento (30–90 s por chamada); o chat usa o leve.
