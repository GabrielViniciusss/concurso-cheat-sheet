# 0008 — Gemini como IA provisória para testes; o objetivo continua sendo o Claude

**Contexto.** A spec (§2) e a [0004](0004-modelos-de-ia.md) definem a API da Anthropic (Opus 5.5 nas tarefas
pesadas, Sonnet 5.5 nas leves). O dono não conseguiu uma chave da API do Claude a tempo de testar a etapa 5
(2026-12-22).

**Decisão (do dono).** Enquanto não houver chave do Claude, a IA roda na **API do Gemini**, só para testar. O destino
final é o Claude: a 0004 continua valendo para quando a chave existir.

A chave é de um amigo do dono, num projeto do Google AI Studio só para isto, **no plano gratuito** (sem cartão,
sem faturamento): ao bater o limite, a API só para de responder. Nesse plano **não há modelo Pro**; os disponíveis
são da família Flash, Flash-Lite e Gemma.

| Uso | Modelo |
|---|---|
| Pesado: ler edital, montar cronograma, gerar material, corrigir discursiva | o melhor Flash que a chave liberar |
| Leve: classificar questão, chat, dicas | Flash ou Flash-Lite |

Os IDs exatos saem da consulta de modelos com a própria chave (`models.list`), feita antes de escrever a etapa 5, e
vão em `AI_MODEL_HEAVY`/`AI_MODEL_LIGHT`. Com faturamento (cerca de US$ 10/mês, segundo o dono da chave) o Pro
ficaria disponível; por ora não.

**Como fica o código.** Toda chamada de IA passa por um módulo só (`src/lib/ai/`), com o provedor escolhido em
`AI_PROVIDER` (`gemini` agora, `anthropic` depois) e os modelos em `AI_MODEL_HEAVY` e `AI_MODEL_LIGHT`. Prompts,
propostas (pendente → aceita/recusada), cota e teto global não dependem do provedor. Voltar ao Claude = escrever o
adaptador da Anthropic (skill `claude-api`) e trocar as variáveis.

**Por quê.** Testar a etapa 5 sem esperar a chave, sem prender o produto ao Gemini.

**Cuidados.**

- No **plano gratuito** o Google pode usar o conteúdo enviado para melhorar os produtos dele. Como a chave fica no
  gratuito, a IA serve para **testes com conteúdo próprio** (editais públicos, materiais seus), não para material
  de amigos. Antes de abrir a IA para outras pessoas: faturamento ligado ou chave do Claude.
- Limites do gratuito são baixos: a cota e o teto do site precisam tratar "limite atingido" como IA indisponível
  (regra 3), sem quebrar a tela.
- Modelo em prévia pode mudar ou sair do ar: conferir a lista de modelos da documentação ao começar a etapa 5 e ao
  publicar.
- Os nomes de modelo vêm da documentação do Google, nunca de memória.

**Alternativas descartadas.** Esperar a chave do Claude (trava a etapa 5); escrever direto para o Gemini sem camada
de provedor (a volta ao Claude viraria reescrita).
