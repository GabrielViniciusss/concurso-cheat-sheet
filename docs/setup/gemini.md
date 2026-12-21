# Gemini (IA provisória para testes)

Por que e até quando: [decisão 0008](../decisions/0008-gemini-provisorio.md). O destino final é o Claude
([anthropic.md](anthropic.md)).

## Situação

Ainda sem chave (2026-12-22). O site funciona sem IA; a IA entra na etapa 5.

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
| `AI_MODEL_HEAVY` | `gemini-3.1-pro-preview` | não |
| `AI_MODEL_LIGHT` | `gemini-3.8-flash` | não |

Sem chave, ou com cota ou crédito esgotado, só a IA para (regra 3 do produto).

## Modelos (conferidos em 2026-12-22)

- `gemini-3.1-pro-preview`: Pro, raciocínio mais profundo, ainda em prévia. Tarefas pesadas.
- `gemini-3.8-flash`: Flash estável mais recente (1M de tokens de entrada, 65 mil de saída). Tarefas leves.
- `gemini-2.5-pro` está descontinuado. Prévias mudam: confira a página de modelos do Gemini API antes de usar.
