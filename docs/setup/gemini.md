# Gemini (IA provisória para testes)

Por que e até quando: [decisão 0008](../decisions/0008-gemini-provisorio.md). O destino final é o Claude
([anthropic.md](anthropic.md)).

## Situação

Chave de um amigo do dono (2026-12-22), num projeto do AI Studio criado só para isto, **plano gratuito, sem
faturamento**: ao bater o limite, a API para de responder (sem cobrança). Sem modelo Pro nesse plano. Uma segunda
chave será criada para a Vercel. Uso: testes com conteúdo próprio (ver cuidados na decisão 0008).

## Passo a passo (dono do projeto)

1. Entrar no **Google AI Studio** (aistudio.google.com) com a conta Google e criar um projeto
   `concursos-cheatsheet`.
2. **Get API key** → criar duas chaves nesse projeto: `local` e `vercel` (uma por lugar, para revogar separado).
3. Plano gratuito serve para testar com conteúdo próprio. Antes de amigos usarem, **ligar o faturamento** do projeto
   (Cloud Billing): no gratuito o Google pode usar o conteúdo enviado para melhorar os produtos. Com faturamento,
   definir um orçamento com alerta no Google Cloud.
4. Colocar a chave `local` no `.env.local` em `GEMINI_API_KEY` (nunca no chat). A `vercel` vai na Vercel como
   sensível, em Production, pela skill `fechar-etapa`.

## Variáveis

| Variável | Valor | Segredo |
|---|---|---|
| `AI_PROVIDER` | `gemini` (depois `anthropic`) | não |
| `GEMINI_API_KEY` | chave do AI Studio | sim |
| `AI_MODEL_HEAVY` | `gemini-3.8-flash` | não |
| `AI_MODEL_LIGHT` | `gemini-3.5-flash-lite` | não |
| `AI_USER_MONTHLY_TOKENS` | cota por pessoa e mês, em tokens (padrão `2000000`) | não |
| `AI_GLOBAL_MONTHLY_TOKENS` | teto do site no mês (padrão `20000000`) | não |

As duas cotas valem para qualquer provedor ([../features/ai/README.md](../features/ai/README.md)).

Sem chave, ou com cota ou crédito esgotado, só a IA para (regra 3 do produto).

## Modelos (testados com a chave em 2026-12-22)

Lista pela própria API (`GET /v1beta/models`, cabeçalho `x-goog-api-key`) e uma chamada curta em cada candidato:

- `gemini-3.1-pro-preview`, `gemini-pro-latest`: aparecem na lista, mas respondem **429** (sem cota no gratuito).
- `gemini-3.8-flash` (Flash estável mais recente; 1M de tokens de entrada, 65 mil de saída) e `gemini-3.7-flash`:
  responderam **503** ("high demand") no teste. É sobrecarga passageira do Google; o adaptador da etapa 5 precisa
  tentar de novo com espera e, se persistir, cair para o modelo leve.
- `gemini-3.5-flash-lite` e `gemini-3.1-flash-lite`: responderam em cerca de 1 s.
- `gemini-4-hydrogen` (o "Hydrogen" da lista do AI Studio): respondeu, mas levou ~10 s para um "ok" e não está na
  página de modelos documentados; avaliar na etapa 5 antes de usar.
- `gemini-2.5-pro` está descontinuado.

Para conferir de novo sem mostrar a chave, um `fetch` em Node lendo `.env.local` com `dotenv` basta.
- `gemini-2.5-pro` está descontinuado. Prévias mudam: confira a página de modelos do Gemini API antes de usar.

## API usada pelo adaptador (conferida em 2026-12-21)

[src/lib/ai/gemini.ts](../../src/lib/ai/gemini.ts) chama a REST `v1beta/models/<modelo>:generateContent` (e
`:streamGenerateContent?alt=sse`) com o cabeçalho `x-goog-api-key`. Formato que funcionou com a chave:

- `systemInstruction: { parts: [{ text }] }`; `contents` com papéis `user` e `model`.
- `generationConfig`: `maxOutputTokens`, `thinkingConfig: { thinkingLevel: "LOW" | "MEDIUM" | "HIGH" }`,
  `responseMimeType: "application/json"` com `responseJsonSchema`. `temperature` é ignorada nos modelos 3.5+.
- Ferramentas: `tools: [{ functionDeclarations: [{ name, description, parametersJsonSchema }] }]` e
  `toolConfig.functionCallingConfig.mode = "AUTO"`. A chamada vem como parte `functionCall { name, args, id }` com
  `thoughtSignature`: o conteúdo do modelo volta **igual** na rodada seguinte (o adaptador guarda em `raw`), e a
  resposta vai como parte `functionResponse { name, id, response: { result } }` em turno `user`.
- Uso: `usageMetadata` — entrada = `promptTokenCount` + `toolUsePromptTokenCount`; saída = `candidatesTokenCount` +
  `thoughtsTokenCount`.
- **Schemas complexos são recusados** ("too many states"): `maxItems`, `minLength`, `pattern`, `minimum` etc. O
  `jsonSchemaOf` manda só a forma (tipos, propriedades, descrições, enums) e o zod confere os limites depois.
- A documentação do Google agora ensina mais a Interactions API; o adaptador continua no `generateContent`, que é o
  que o resto do código espera (turnos sem estado no servidor).

## Velocidade observada (plano gratuito, 2026-12-21)

- `gemini-3.8-flash`: 30–90 s mesmo em chamadas pequenas, com 503 frequente. Leitura geral do edital da PF (128 mil
  tokens de entrada): ~72 s.
- `gemini-3.6-flash`: 10–25 s. `gemini-3.5-flash-lite`: 1–8 s.
- Por isso o modelo pesado cai para o leve após 2 tentativas, o chat usa o leve, e a leitura do edital roda em
  etapas, uma por requisição ([../decisions/0010-ia-cota-e-tarefas-em-etapas.md](../decisions/0010-ia-cota-e-tarefas-em-etapas.md)).

## Busca na web (etapa 7)

`webSearch` ([src/lib/ai/index.ts](../../src/lib/ai/index.ts)) usa o "grounding with Google Search" do Gemini
(ferramenta `google_search`). Sonda de 2026-12-22: no plano gratuito ela responde **429**, como diz a tabela de
preços (no Gemini 3 o recurso só existe no pago: 5 mil buscas por mês grátis, depois cobrado por busca). Por isso fica
desligada (`AI_WEB_SEARCH` vazio) e as telas escondem o botão.

Os termos do grounding (versão de 23/3/2026) também mandam: mostrar o resultado só a quem perguntou, sem alterar, junto
com as "Search Suggestions" (`suggestionsHtml`, num iframe sem scripts), e **não guardar** os resultados numa base
nem fazer cache. Cada consulta pesa `AI_WEB_SEARCH_QUERY_TOKENS` (padrão 25 mil) na cota da pessoa.
