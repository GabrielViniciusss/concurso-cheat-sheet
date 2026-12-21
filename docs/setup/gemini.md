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
