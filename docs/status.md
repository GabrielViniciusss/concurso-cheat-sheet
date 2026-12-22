# Status

Onde o projeto está, na ordem da seção 8 de [spec/prompt.md](spec/prompt.md). Atualize ao fechar trabalho: o próximo
agente começa por aqui.

| Etapa | Situação |
|---|---|
| 1. Base: projeto, banco com RLS, conta, visual, primeira publicação | **feita** e publicada |
| 2. Concurso na mão e biblioteca de materiais (leitor e editor) | **feita** e publicada |
| 3. Cronograma manual e tela "Hoje" | **feita** e publicada |
| 4. Banco de questões, envio de prova em PDF, listas, marcações, caderno de erros | **feita** e publicada |
| 5. IA: edital, chat, propostas, cronograma conversado, materiais, classificação, perfil da banca, inéditas, dúvidas | **feita** (Gemini provisório), falta só o adaptador do Claude, que depende da chave |
| 6. Simulados e discursiva | não começada |
| 7. Radar (PCI) e busca automática de provas | não começada |
| 8. Fórum, desempenho, compartilhamento, avisos | não começada |

Construído até agora: [features/](features/README.md). Publicado em https://concursos-cheatsheet.vercel.app.

## Pendências do dono do projeto

- [x] Chave do Gemini na Vercel (2026-12-21, sensível, com `AI_PROVIDER` e os modelos). IA no plano gratuito = só
  testes com conteúdo próprio ([setup/gemini.md](setup/gemini.md)).
- [ ] Chave da API do Claude, destino final da IA ([setup/anthropic.md](setup/anthropic.md)).

Feito em 2026-12-21: Auth do Supabase em produção (URLs e modelos de e-mail via `scripts/supabase-auth.mjs`), conta
do dono criada e promovida a administradora.

## Pedidos do dono para etapas futuras

Pedidos feitos durante o trabalho que complementam a [spec](spec/prompt.md). Valem como parte dela.

- **Cronograma só por conteúdo** (2026-12-22): nada de plano por horas; pessoas levam tempos diferentes para o mesmo
  conteúdo. A conversa da IA (etapa 5) não pergunta "conteúdo ou horas"
  ([decisions/0007](decisions/0007-cronograma-por-conteudo-e-sem-ia.md)).
- **IA provisória no Gemini** (2026-12-22): até haver chave do Claude, a etapa 5 usa o Gemini só para testes, atrás
  de uma camada de provedor; o objetivo final é o Claude ([decisions/0008](decisions/0008-gemini-provisorio.md)).
- **Uso principal do site** (2026-12-21): a IA lê o edital, separa os conteúdos, gera os materiais em Markdown e
  monta o cronograma interativo (a tela "Hoje" desenha; a IA só gera os dados). Depois de criar o concurso pelo
  edital, oferecer um fluxo guiado: "gerar materiais dos tópicos sem material" e "montar meu cronograma com IA".
- **Materiais globais** (2026-12-21): material gerado pela IA sobre um assunto comum fica global e é reaproveitado;
  acréscimos a um global, pedidos por usuários ou pela IA (mudança de regra, por exemplo), viram solicitação para o
  administrador ([decisions/0009](decisions/0009-materiais-globais-da-ia.md)).

- **Etapa 4 — classificação manual das questões** (2026-12-21): na tela de conferência da prova, selecionar várias
  questões de uma vez e definir matéria, assunto e dificuldade em lote. Na etapa 5 a IA só automatiza essa mesma
  classificação (preenche como sugestão; o fluxo manual continua existindo).
- **Etapa 4 — ranking de usuários no banco de questões** (2026-12-22, critérios definidos pelo dono):
  - dois rankings, ambos **gerais** (todo mundo): **% de acerto** e **quantidade de questões resolvidas**;
  - só a **primeira tentativa** de cada questão conta (refazer não muda nada);
  - **temporadas de 2 meses**, depois tudo zera; a contagem de dias e horas até o reinício fica visível;
  - **todos aparecem** com o nome de exibição, com opção de sair na conta;
  - **mínimo de 10 questões** na temporada para entrar no ranking de acerto (2026-12-21).

## Próximo passo

1. **Adaptador da Anthropic** quando houver chave (carregar a skill `claude-api` antes; modelos da decisão 0004).
   Hoje `AI_PROVIDER=anthropic` conta como "IA não configurada".
2. **Etapa 6:** simulados e discursiva.

Etapa 5 entregue ([features/ai/](features/ai/README.md)), com o Gemini provisório:
- camada de IA (`src/lib/ai/`, cota em tokens, tarefas em etapas), leitura do edital com cache, propostas e chat do
  concurso com ferramentas e fontes;
- **Preparar com IA** (`/concursos/[id]/preparar`, [features/ai/prepare.md](features/ai/prepare.md)): materiais dos
  tópicos sem material, um tópico por chamada, e o cronograma montado com a IA (a IA ordena e prioriza, o código põe
  no calendário com simulado semanal e revisão);
- **materiais com IA e biblioteca comum** ([features/materials/ai_materials.md](features/materials/ai_materials.md)):
  material de tópico global e reaproveitado, ligado à biblioteca de cada pessoa; acréscimos ao comum viram pedido ao
  admin; melhorar um material; anotação/PDF → material;
- **classificação de provas na conferência** ([features/questions/ai_classification.md](features/questions/ai_classification.md)):
  partes de 8 com progresso em `ai_jobs`, só preenche o vazio (ou substitui se pedido), nunca troca o gabarito, selo
  "IA discorda do gabarito". Achado: o modelo leve copia o gabarito se explica antes de responder, então o schema pede
  a resposta primeiro;
- **perfil da banca** por código (`/questoes/bancas/[id]`, [features/questions/banca_profile.md](features/questions/banca_profile.md))
  e **inéditas** na aba Questões do concurso ([features/questions/ineditas.md](features/questions/ineditas.md)):
  descarta as parecidas demais com o banco e as que uma segunda chamada não acerta sem o gabarito;
- **dúvidas nas questões** ([features/questions/doubts.md](features/questions/doubts.md)): conversa ao lado da
  questão, dica sem gabarito antes de responder, dúvidas salvas, "Minhas dúvidas", filtro "Com dúvida salva", dúvida
  → acréscimo a um material.

Etapa 4 entregue ([features/questions/](features/questions/README.md)): envio de prova e gabarito em PDF com
extração por código (FGV e Cebraspe), conferência com classificação em lote, banco com filtros (geral e na aba do
concurso), questões próprias, marcas, listas, caderno de erros, bloco de questões no cronograma e ranking.
O ranking de acerto exige 10 questões na temporada (`RANKING_MIN_ANSWERS`, definido pelo dono).

Pendências técnicas conhecidas (não bloqueiam):
- OCR para prova em PDF digitalizado (hoje a extração recusa com aviso); o mesmo vale para PDF escaneado em
  "transformar em material".
- Perfil da banca recalculado a cada abertura (até 6000 questões por banca); pôr cache se ficar lento.
- Inéditas entram direto no banco compartilhado (só com as duas conferências da spec), sem revisão do admin; a revisão
  das questões entra com a da etapa 8.
- Publicar dúvida no fórum (etapa 8) e abrir a conversa só depois de finalizar no modo prova (etapa 6).
- Retificação do edital (spec §4.3: nova versão, mostrar o que mudou e avisar quem está no concurso) ainda não existe;
  o aviso depende das notificações da etapa 8.
- Conferência com 70 questões renderiza 70 formulários de correção: ~2 s em produção; classificar recarrega tudo.
  Se ficar lento com provas maiores, abrir o formulário só ao clicar.
- Revisão pelo admin das questões propostas ao banco e das denúncias (etapa 8).
- 404 intermitente no console do smoke em 390 px (`/inicio`, `/materiais/novo`); o smoke agora registra a URL que
  falhou. Suspeita: prefetch de link para um dia excluído numa página escondida (Activity).
- Erro de hidratação no menu inferior visto só no `next dev` durante compilação sob demanda (servidor renderiza o
  menu do concurso anterior); não aparece no build de produção (smoke completo sem erros no console). Investigar se
  voltar a aparecer.
- Tela de admin para publicar concursos e fluxo de sugestão de correção ao catálogo
  ([decisions/0006](decisions/0006-concurso-manual-privado.md)).
