# Anthropic (API do Claude)

## Situação

Sem chave ainda (2026-12-22). Enquanto isso, a IA da etapa 5 usa o Gemini para testes
([gemini.md](gemini.md), [decisão 0008](../decisions/0008-gemini-provisorio.md)). O Claude continua sendo o destino final.

Caminho escolhido: créditos mensais de API de um plano Claude **Team** (até US$ 500/mês somados por assento). Quem
liga os créditos a uma organização do Console é o Primary Owner/Owner do Team, e a ligação é permanente. O dono do
projeto é membro comum do Team, então depende do dono do plano. Alternativa: créditos pré-pagos numa organização
própria do Console (plano Pro não traz créditos de API).

## Como deve ficar

1. Organização do Console com os créditos ligados.
2. Workspace `concursos-cheatsheet` com **limite de gasto mensal**.
3. Duas chaves nesse workspace: `local` (vai no `.env.local`) e `vercel` (vai na Vercel, sensível), em
   `ANTHROPIC_API_KEY`. Uma por lugar, para revogar separado.

Quando os créditos acabam, a API para (nada é cobrado no plano). O site precisa tratar isso como "IA indisponível".

## Modelos

Decisão do dono do projeto ([../decisions/0004-modelos-de-ia.md](../decisions/0004-modelos-de-ia.md)):

| Uso | Modelo | Esforço |
|---|---|---|
| Pesado: ler edital, montar cronograma, gerar material/artefato, corrigir discursiva | `claude-opus-5-5` | `high` |
| Leve: classificar questão, chat, dicas | `claude-sonnet-5-5` | `high` |

Antes de escrever código de IA, carregue a skill `claude-api` (parâmetros e formatos mudam rápido).
