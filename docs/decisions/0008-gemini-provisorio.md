# 0008 — Gemini como IA provisória para testes; o objetivo continua sendo o Claude

**Contexto.** A spec (§2) e a [0004](0004-modelos-de-ia.md) definem a API da Anthropic (Opus 5.5 nas tarefas
pesadas, Sonnet 5.5 nas leves). O dono não conseguiu uma chave da API do Claude a tempo de testar a etapa 5
(2026-12-22).

**Decisão (do dono).** Enquanto não houver chave do Claude, a IA roda na **API do Gemini**, só para testar. O destino
final é o Claude: a 0004 continua valendo para quando a chave existir.

| Uso | Modelo Gemini (conferido em 2026-12-22) |
|---|---|
| Pesado: ler edital, montar cronograma, gerar material, corrigir discursiva | `gemini-3.1-pro-preview` (Pro, raciocínio mais profundo; ainda em prévia) |
| Leve: classificar questão, chat, dicas | `gemini-3.8-flash` (Flash estável mais recente) |

**Como fica o código.** Toda chamada de IA passa por um módulo só (`src/lib/ai/`), com o provedor escolhido em
`AI_PROVIDER` (`gemini` agora, `anthropic` depois) e os modelos em `AI_MODEL_HEAVY` e `AI_MODEL_LIGHT`. Prompts,
propostas (pendente → aceita/recusada), cota e teto global não dependem do provedor. Voltar ao Claude = escrever o
adaptador da Anthropic (skill `claude-api`) e trocar as variáveis.

**Por quê.** Testar a etapa 5 sem esperar a chave, sem prender o produto ao Gemini.

**Cuidados.**

- No **plano gratuito** da API do Gemini o Google pode usar o conteúdo enviado para melhorar os produtos dele. Aqui
  iriam editais, materiais e discursivas de pessoas reais: com amigos usando, ligar o faturamento (plano pago não
  usa os dados assim) ou testar só com conteúdo próprio.
- Modelo em prévia pode mudar ou sair do ar: conferir a lista de modelos da documentação ao começar a etapa 5 e ao
  publicar.
- Os nomes de modelo vêm da documentação do Google, nunca de memória.

**Alternativas descartadas.** Esperar a chave do Claude (trava a etapa 5); escrever direto para o Gemini sem camada
de provedor (a volta ao Claude viraria reescrita).
