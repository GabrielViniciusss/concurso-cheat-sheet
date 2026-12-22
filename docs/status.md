# Status

Onde o projeto está, na ordem da seção 8 de [spec/prompt.md](spec/prompt.md). Atualize ao fechar trabalho: o próximo
agente começa por aqui.

| Etapa | Situação |
|---|---|
| 1. Base: projeto, banco com RLS, conta, visual, primeira publicação | **feita** e publicada |
| 2. Concurso na mão e biblioteca de materiais (leitor e editor) | **feita** e publicada |
| 3. Cronograma manual e tela "Hoje" | **feita** e publicada |
| 4. Banco de questões, envio de prova em PDF, listas, marcações, caderno de erros | **feita** e publicada |
| 5. IA: edital, chat, propostas, cronograma conversado, materiais, classificação, perfil da banca, inéditas, dúvidas | **em andamento** (Gemini provisório): base, leitura do edital, chat e propostas feitos; faltam materiais, classificação, perfil da banca, inéditas e dúvidas |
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

Continuar a etapa 5 ([features/ai/](features/ai/README.md)). Feito: camada de IA (`src/lib/ai/`, adaptador do
Gemini, cota em tokens, tarefas em etapas), leitura do edital com cache ([features/exams/edital_reading.md](features/exams/edital_reading.md)),
propostas e chat do concurso com ferramentas e fontes ([features/ai/chat.md](features/ai/chat.md)). Na ordem:

1. **Materiais com IA** (spec §4.4 e [decisão 0009](decisions/0009-materiais-globais-da-ia.md)): gerar a partir de
   tópicos (por partes, seção a seção), globais por assunto comum com cópia própria, solicitações de acréscimo ao
   global para o admin, melhorar um existente, notas/PDF → material, "gerado por IA, não revisado".
2. **Fluxo guiado** depois de criar o concurso pelo edital: gerar materiais dos tópicos sem material e montar o
   cronograma com IA (modelo pesado, em etapas).
3. Classificação de questões na conferência (sugestão, com aviso de divergência).
4. Perfil da banca (por código, mostrando a amostra), inéditas (com conferência por segunda chamada), dúvidas nas
   questões ("Minhas dúvidas").
5. Adaptador da Anthropic quando houver chave.

Etapa 4 entregue ([features/questions/](features/questions/README.md)): envio de prova e gabarito em PDF com
extração por código (FGV e Cebraspe), conferência com classificação em lote, banco com filtros (geral e na aba do
concurso), questões próprias, marcas, listas, caderno de erros, bloco de questões no cronograma e ranking.
O ranking de acerto exige 10 questões na temporada (`RANKING_MIN_ANSWERS`, definido pelo dono).

Pendências técnicas conhecidas (não bloqueiam):
- OCR para prova em PDF digitalizado (hoje a extração recusa com aviso).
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
