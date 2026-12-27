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
| 6. Simulados e discursiva | **feita** e publicada |
| 7. Radar e busca automática de provas | **feita** e publicada; PCI espera autorização |
| 8. Fórum, desempenho, compartilhamento, avisos | **feita** e publicada |

Construído até agora: [features/](features/README.md). Publicado em https://concursos-cheatsheet.vercel.app.

## Pendências do dono do projeto

- [x] Chave do Gemini na Vercel (2026-12-21, sensível, com `AI_PROVIDER` e os modelos). IA no plano gratuito = só
  testes com conteúdo próprio ([setup/gemini.md](setup/gemini.md)).
- [ ] Chave da API do Claude, destino final da IA ([setup/anthropic.md](setup/anthropic.md)).
- [x] Conta no INlabs (2026-12-22): `INLABS_EMAIL`/`INLABS_PASSWORD` no `.env.local` e na Vercel (sensíveis, só
  produção). Login e download conferidos; parser calibrado em 3 dias reais ([setup/inlabs.md](setup/inlabs.md)).
- [x] Pedido de autorização à PCI Concursos enviado pelo dono (2026-12-22). Aguardando resposta; com a autorização por
  escrito, `PCI_AUTHORIZED=on` ([decisions/0011](decisions/0011-radar-pci-depende-de-autorizacao.md)).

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
- **Radar e busca de provas sem a PCI até haver autorização** (2026-12-22): os termos de uso da PCI proíbem integrar
  o MCP a sites de terceiros sem autorização por escrito. O dono decidiu pedir a autorização; até lá o adaptador da PCI
  fica escrito e desligado, e o Radar usa outras fontes ([decisions/0011](decisions/0011-radar-pci-depende-de-autorizacao.md)).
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

## Revisão geral (2026-12-26, commit 4a72450)

Correções pedidas pelo dono, na ordem; itens 1 e 2 primeiro, o 6 só depois do 1 ao 4.

- [x] 1. Cache de editais envenenável: `ai_jobs` agora só é escrito pelo servidor (`src/lib/ai/jobs.ts`) e o cache
  grava só sob o SHA dos bytes lidos ([features/exams/edital_reading.md](features/exams/edital_reading.md)).
- [x] 2. Ranking fraudável: denunciar não muda mais o ranking; só a denúncia aceita pelo admin tira a questão, para
  todos. A denúncia tira a questão do Desempenho de quem denunciou ([decisions/0012](decisions/0012-denuncia-so-tira-do-ranking-se-aceita.md)).
- [x] 3. Caminhos de arquivo (`edital_path`, `booklet_path`, `answer_key_path`, `sheet_path`) só na pasta de quem
  grava, por gatilho (admin e servidor livres).
- [x] 4. `typecheck` roda `next typegen` antes (falhava num clone novo); CI no GitHub Actions com tipos, lint e
  testes unitários a cada push, sem segredos ([setup/ci.md](setup/ci.md)).
- [x] 5. Cota em dólares e cache de prompt registrados em [setup/anthropic.md](setup/anthropic.md#ao-escrever-o-adaptador-pedido-da-revisão-de-2026-12-26),
  para aplicar junto com o adaptador do Claude.
- [x] 6. Publicar concurso pelo admin e avisar cópias privadas (`/admin/concursos`,
  [decisions/0013](decisions/0013-concurso-duplicado-e-catalogo.md)); inéditas esperam revisão, com selo e aba
  "Inéditas" em `/admin/moderacao` ([decisions/0014](decisions/0014-ineditas-com-revisao.md)); retificação do edital
  em versões, com ou sem IA, e a tela "O que mudou" ([decisions/0015](decisions/0015-retificacao-em-versoes-e-topicos-aposentados.md)).
  Junto: o ranking conta só o banco compartilhado (questão cadastrada à mão contava para quem a criou).
- [x] 7. Integração 146 passam (8 pulados: IA ao vivo), PDFs reais 8/8, smoke nas duas larguras e nos dois temas
  (`--dark`); prints em `.screenshots/revisao/`.

## Segunda revisão (2026-12-26, commit c7667d5)

- [x] 1. Cancelar retificação com mudanças exige "Concluir assim mesmo" ou "Desfazer e cancelar" (volta à foto do
  início, tópicos com o mesmo id) ([features/exams/retification.md](features/exams/retification.md)).
- [x] 2. `edital_sha256` só o servidor grava, dos bytes do PDF na pasta de quem chama; `edital_version` só
  `publish_edital_version` sobe.
- [x] 3. Aviso `inedita_review` a quem gerou quando o admin revisa; dispensar a linha "já está no catálogo" da cópia
  privada (some também quando a pessoa já entrou no do catálogo).

## Pendências técnicas (2026-12-26)

Pedido do dono: implementar as pendências técnicas, menos OCR (sem PDF escaneado por enquanto). Feito: rever a
recusa de inédita, inéditas repetidas na fila, revisão das questões propostas ao banco (origem "da comunidade",
[decisions/0016](decisions/0016-questao-proposta-aceita-no-banco.md)), marca "resposta da IA" só pelo servidor,
paginação do fórum, limpeza dos tópicos aposentados, IA lendo todos os cargos na retificação, prazo do Radar pelo
Diário Oficial ([decisions/0018](decisions/0018-radar-prazo-atualizado-pelo-diario-oficial.md)), cache do perfil da
banca, formulários da conferência sob demanda e investigação do 404 do smoke.

## Próximo passo

1. **Adaptador da Anthropic** quando houver chave (carregar a skill `claude-api` antes; modelos da decisão 0004),
   com cota em dólares e cache de prompt ([setup/anthropic.md](setup/anthropic.md)).
   Hoje `AI_PROVIDER=anthropic` conta como "IA não configurada".
2. **Resposta da PCI:** se autorizar, ligar `PCI_AUTHORIZED=on` e conferir os limites pedidos; o `checkNewProvas`
   (provas novas por dia) passa a ter fonte.
3. **Conferir o Radar** nas primeiras semanas: o parser do Diário Oficial foi calibrado em 3 dias, quase só concursos
   federais de professor; prefeituras e conselhos podem pedir regras novas ([features/radar/sync.md](features/radar/sync.md)).

Etapa 8 entregue (todas as etapas da spec construídas; falta só o adaptador do Claude):
- **fórum** ([features/forum/](features/forum/README.md)): da questão (escondido até responder) e do concurso do
  catálogo com filtro por cargo, publicar dúvida da IA, útil, denúncia, Markdown seguro, limite de 5 por minuto;
  **moderação** em `/admin/moderacao` (denúncias do fórum e das questões, ocultar, fixar, bloquear);
- **desempenho** ([features/performance/](features/performance/README.md)): por matéria e assunto (primeira
  tentativa, 12 meses), evolução semanal, simulados × mínimos, cobertura do edital, pontos fracos com "Propor ajuste no
  cronograma" (abre o chat preenchido);
- **compartilhar materiais** ([features/materials/sharing.md](features/materials/sharing.md)): por e-mail com
  resposta neutra; quem recebe lê, faz a própria cópia ou sai; consultas de materiais auditadas para filtrar o dono;
- **avisos** ([features/notifications/](features/notifications/README.md)): sino com contagem, `/avisos`, gatilhos no
  banco (resposta no fórum, retificação, prova nova, decisão do catálogo, compartilhamento) e cron diário (prazos de
  inscrição e prova, concurso novo nos filtros salvos do Radar).

Etapa 7 entregue ([decisions/0011](decisions/0011-radar-pci-depende-de-autorizacao.md)):
- **Radar** ([features/radar/](features/radar/README.md)): fontes atrás de uma interface, sincronizadas todo dia
  pelo cron `/api/cron/radar`: catálogo do site, Diário Oficial pelo INlabs (seção 3; calibrado em 3 dias reais:
  7 aberturas, nenhum falso) e PCI (desligada). Filtros, prazo, "vou fazer esse", pedidos para o
  catálogo com aprovação do admin em `/radar/pedidos`;
- **provas anteriores** ([features/questions/prior_search.md](features/questions/prior_search.md)): provas da banca no
  banco, importação de PDF público (robots.txt, contra endereço privado, 50 MB) e pedido de ajuda com o envio
  preenchido;
- **busca na web sob demanda** (`webSearch` em `src/lib/ai`, `AI_WEB_SEARCH=on`) no Radar e nas provas anteriores:
  mostrada só a quem pediu e nada guardado (termos do Google). Escondida hoje: o Gemini gratuito não tem busca (429);
  não testada ao vivo.

Etapa 6 entregue:
- **simulados** ([features/mocks/](features/mocks/README.md)): do banco pelas regras do edital (matérias por bloco,
  incidência da banca, completo ou reduzido), prova anterior (questões na tela ou folha ao lado do caderno) e PDF
  próprio com folha e gabarito digitado; modo prova com prazo no banco (o gabarito nunca chega à página), nota por
  bloco com desconto e mínimos, lista com os erros; respostas entram no banco de questões ao finalizar;
- **discursiva** ([features/essays/](features/essays/README.md)): temas à mão ou pela IA com espelho, escrita com
  cronômetro, salvamento automático e linhas estimadas, conferência pelo espelho sem IA, correção com IA por critério
  (nota estimada), versão reescrita e histórico;
- chat ganhou `propor_simulado` (proposta `mock_exam`) e `corrigir_discursiva`; o "Hoje" mostra atalhos "Fazer um
  simulado" e "Treinar a discursiva" nos blocos que pedem.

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
- Inéditas: uma aprovada não volta a pendente nem é recusada (para tirar do banco: ocultar ou denúncia aceita); a
  marca "Parecida com outra inédita" na fila olha só as 100 pendentes mostradas e até 3000 aprovadas das mesmas matérias.
- Questão proposta e aceita no banco não volta a ser privada ([decisions/0016](decisions/0016-questao-proposta-aceita-no-banco.md)).
- Fórum: a marca "resposta da IA" quer dizer "publicada de uma dúvida salva" (a pessoa pode editar o texto); sem busca
  dentro do fórum; as respostas de um tópico continuam limitadas a 500.
- Radar: as regras de prorrogação e retificação no Diário Oficial ([decisions/0018](decisions/0018-radar-prazo-atualizado-pelo-diario-oficial.md))
  só foram testadas com textos sintéticos (os 3 dias calibrados não tinham nenhuma): conferir com os primeiros atos
  reais. Prazo só no anexo é dito ("prazo no cronograma do edital") com o site das inscrições, não lido.
- Simulado: a pessoa pode abrir uma questão do simulado em outra aba, pelo banco, e ver o gabarito lá (limitação
  aceita, documentada em [features/mocks/](features/mocks/README.md)).
- "Manter atualizado" das provas (busca diária de provas novas) só tem o ponto de encaixe (`checkNewProvas`), que
  depende da PCI; o aviso de prova nova já sai quando uma prova é publicada no banco.
- Smoke do navegador: rodar contra `next start`, não `next dev`. Nesta máquina (7,5 GB, com outros serviços) o
  `next dev` com o Chromium derrubou o WSL duas vezes.
- Retificação: a IA lê os outros cargos só quando o PDF novo traz o mesmo nome (cargo renomeado fica para ajuste à
  mão); sugestão de correção de membro vai pelo fórum do concurso, sem fila própria.
- Conferência: as questões abrem só leitura e o formulário só no "Editar"; salvar uma questão ainda renderiza a página
  de novo, e a lista não é paginada.
- Perfil da banca em cache por banca (`use cache: remote`, até 1 hora, expirado nas escritas do banco): conferir na
  Vercel que o cache remoto está ativo (sem ele, cai na memória de cada instância).
- 404 intermitente no console do smoke em 390 px: não reproduz contra `next start` (4 rodadas limpas); o smoke agora
  diz o passo e o tipo do pedido de cada erro ([setup/ambiente-local.md](setup/ambiente-local.md)).
- Erro de hidratação no menu inferior visto só no `next dev` durante compilação sob demanda (servidor renderiza o
  menu do concurso anterior); não aparece no build de produção (smoke completo sem erros no console). Investigar se
  voltar a aparecer.
