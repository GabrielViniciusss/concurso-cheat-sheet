# 0004 — Modelos de IA

**Contexto.** A especificação pede um modelo mais barato para tarefas simples e um mais forte para edital,
cronograma e discursiva. A sugestão inicial era Haiku 5.5 para as simples.

**Decisão (do dono do projeto).** Tarefas pesadas — ler edital, montar cronograma, gerar material/artefato, corrigir
discursiva — com `claude-opus-5-5`, esforço `high`. Tarefas leves — classificar questão, chat, dicas — com
`claude-sonnet-5-5`, esforço `high`.

**Por quê.** Qualidade nas respostas do dia a dia pesa mais que o custo nesta fase, que usa créditos do plano Team.

**Alternativas descartadas.** Haiku 5.5 nas tarefas leves (cerca de 20 vezes mais barato que o Sonnet).

**Situação.** Provisoriamente, até haver chave do Claude, a IA roda no Gemini ([0008](0008-gemini-provisorio.md)).
Esta decisão volta a valer quando a chave existir.

**Consequências.** Modelo e esforço por nível em variáveis de ambiente. Não trocar por modelo mais barato sem
perguntar ao dono. Mostrar o gasto ao usuário e respeitar a cota mensal e o teto global.
