# 0010 — Cota de IA em tokens; tarefas longas em etapas puxadas pela página; edital em cache pelo SHA-256

**Contexto.** A spec (§4.6) pede cota mensal por usuário e teto global, tarefas longas em etapas com progresso salvo,
e edital lido uma vez só. A Vercel corta a função em `maxDuration` (até 300 s), e no Gemini gratuito uma leitura de
edital grande leva minutos.

**Decisão.**

1. **Cota em tokens** (entrada + saída), por pessoa e por mês, e um teto do site, em `AI_USER_MONTHLY_TOKENS` e
   `AI_GLOBAL_MONTHLY_TOKENS`. Contagem em `ai_usage`/`ai_usage_global`, escrita só por `record_ai_usage`
   (`service_role`). O mês é o de `America/Sao_Paulo`.
2. **Tarefa longa = linha em `ai_jobs`, uma etapa por requisição, puxada pela página** (`POST /api/ai/edital/<id>`
   em laço, com trava otimista por etapa). O estado fica no banco; sair e voltar continua de onde parou. O estado é
   escrito só pelo servidor (a pessoa lê e apaga): ele guia escritas com a service role em dados compartilhados,
   como o cache abaixo (corrigido em 2026-12-26, migration `20261227110000`).
3. **Leitura do edital em cache pelo SHA-256 do PDF** (`edital_readings`, só `service_role`), com o conteúdo de cada
   cargo lido só quando alguém escolhe aquele cargo. O SHA da gravação é sempre o dos bytes lidos naquela etapa.

**Por quê.** Tokens medem o custo real nos dois provedores (pedidos não: uma leitura de edital vale centenas de
mensagens de chat). Etapas curtas cabem no `maxDuration` sem infraestrutura nova. O hash pega o mesmo arquivo enviado
por pessoas diferentes, sem depender de título digitado.

**Alternativas descartadas.**

- *Cota em número de pedidos ou em reais:* pedidos não refletem custo; reais dependem da tabela de preço de cada
  provedor e mudam.
- *Workflow SDK / fila (Vercel Queues, cron):* o guia do Next sugere para tarefas longas, mas exige serviço novo e
  configuração na Vercel; o laço pela página resolve enquanto a tarefa só anda com alguém olhando (a leitura só
  serve para quem está criando o concurso).
- *Ler todos os cargos de uma vez:* editais grandes têm dezenas de cargos; ler só o escolhido gasta uma fração.

**Consequências.** Uma tarefa abandonada fica parada (sem ninguém puxando); a limpeza diária apaga as paradas há 30
dias. Se surgir tarefa que precise andar sem a página aberta (gerar todos os materiais de um edital, por exemplo),
reavaliar uma fila.
