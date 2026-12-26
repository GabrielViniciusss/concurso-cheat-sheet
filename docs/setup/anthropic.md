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

## Ao escrever o adaptador (pedido da revisão de 2026-12-26)

Duas coisas entram junto com o adaptador, não depois.

### 1. Cota em dólares, não em tokens

Hoje a cota é em tokens: `AI_USER_MONTHLY_TOKENS` (padrão 2 milhões por pessoa) e `AI_GLOBAL_MONTHLY_TOKENS`
(20 milhões no site), em `ai_usage`/`ai_usage_global` ([decisão 0010](../decisions/0010-ia-cota-e-tarefas-em-etapas.md)).
Isso servia no Gemini gratuito, mas no Claude não acompanha o custo:

- entrada e saída custam muito diferente, e o Opus custa o dobro do Sonnet. Preços de tabela em 2026-11 (US$ por
  milhão de tokens; **confira a página de preços antes de configurar**):

  | Modelo | Entrada | Saída | Leitura de cache |
  |---|---|---|---|
  | `claude-opus-5-5` | 4 | 20 | 0,20 |
  | `claude-sonnet-5-5` | 2 | 10 | 0,10 |

- os mesmos 2 milhões de tokens custam de US$ 4 (só entrada no Sonnet) a US$ 40 (só saída no Opus) por pessoa; os
  20 milhões do site vão de US$ 40 a US$ 400, perto do teto dos créditos do Team (US$ 500/mês).

Como fazer:

- Gravar por chamada o custo estimado, com os tokens separados (entrada, saída, escrita e leitura de cache), e somar
  em dólares por pessoa e no site, no lugar (ou ao lado) dos tokens.
- Preço em variável de ambiente, por modelo e tipo de token (ex.: `AI_PRICE_HEAVY_INPUT`, `AI_PRICE_HEAVY_OUTPUT`,
  `AI_PRICE_HEAVY_CACHE_READ`, idem `LIGHT`), em US$ por milhão: preço muda sem deploy de código.
- Limites em dólares: `AI_USER_MONTHLY_USD` e `AI_GLOBAL_MONTHLY_USD`, com o global abaixo do limite de gasto do
  workspace no Console (o do Console é a trava de verdade; o do site avisa antes e mantém o resto funcionando).
- A tela de uso em `/conta` mostra o quanto da cota a pessoa usou (em %, sem dólar se não fizer sentido para ela).
- Migration nova para as colunas; os números antigos em tokens podem ficar só para histórico.

### 2. Cache de prompt

Use cache nas chamadas que repetem um contexto grande. A skill `claude-api` explica o formato atual (`cache_control`,
ordem `tools` → `system` → `messages`, prefixo mínimo por modelo, conferir `usage.cache_read_input_tokens`).

- **Leitura do edital** (`src/lib/ai/tasks/edital.ts`): a fase geral manda o texto inteiro (até 700 mil caracteres) e
  a fase de cada cargo manda só as páginas do cargo, com prefixos diferentes. Para o cache ajudar, ponha o texto do
  edital num prefixo fixo, igual nas duas fases (sistema + edital), e o pedido de cada fase depois dele. Medir:
  com o cache, a segunda etapa deve vir quase toda como leitura de cache.
- **Chat do concurso**: o contexto do concurso e dos materiais é o mesmo a cada mensagem; fica no prefixo, com as
  mensagens novas depois.
- O que muda a cada chamada (data de hoje, ids) vai depois do último ponto de cache, senão o cache nunca acerta.
- O custo da escrita e da leitura do cache entra na conta do item 1.
