# Retificação do edital e "O que mudou"

## O que faz

Quem pode editar o concurso envia o PDF de uma retificação; o site registra uma **nova versão do edital** com a lista
do que mudou (datas, cargo, regras por bloco, tópicos) e avisa quem estuda aquele concurso (spec §4.3). Com IA, o PDF
novo é lido e as diferenças viram caixas de marcar; sem IA, a pessoa edita os dados nas telas de sempre. Todos os
leitores do concurso veem o histórico em "O que mudou". Decisão: [0015](../../decisions/0015-retificacao-em-versoes-e-topicos-aposentados.md).

## Onde

- `/concursos/[id]/edital/retificacao` ([page.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/edital/retificacao/page.tsx)):
  começar, acompanhar a leitura da IA, marcar o que aplicar, ver as mudanças até agora, concluir ou cancelar.
- `/concursos/[id]/edital/versoes` ([page.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/edital/versoes/page.tsx)):
  "O que mudou no edital", uma seção por versão (`#versao-N`), da mais nova para a mais antiga.
- Página Edital: botões "O que mudou no edital" (se houver versões) e "Enviar retificação" (quem edita), aviso de
  retificação em andamento e a lista "Retirados do edital" ([retification-bar.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/edital/retification-bar.tsx)).
- Actions em [retificacao/actions.ts](../../../src/app/%28app%29/concursos/%5Bid%5D/edital/retificacao/actions.ts):
  `startRetification`, `readRetificationWithAi`, `chooseRetificationRole`, `applyRetification`,
  `concludeRetification`, `cancelRetification`.
- Lógica pura em [src/lib/exams/retification.ts](../../../src/lib/exams/retification.ts) (foto, diferença, texto em
  português, proposta da IA, aplicação); banco em [retification-server.ts](../../../src/lib/exams/retification-server.ts).

## Fluxo

1. **Começar** ("Enviar retificação"): PDF novo (do navegador direto para o bucket `editais`, na pasta de quem envia),
   nota opcional "o que mudou" e, com IA disponível, "Ler o novo PDF com IA" (marcado). A action confere o arquivo
   (`ownUploadedPdf`), calcula o SHA-256, tira a **foto** do concurso (datas e, de cada cargo, nome, vagas,
   remuneração, regras e tópicos ativos) e cria o rascunho em `exam_edital_versions`. Já existe um rascunho? Abre o
   que existe (um por concurso).
2. **Com IA:** a leitura é a mesma do cadastro pelo edital ([edital_reading.md](edital_reading.md)): tarefa
   `edital_reading` em `ai_jobs` com `target_id` = id do rascunho, uma etapa por chamada de `POST /api/ai/edital/[jobId]`,
   cache por SHA. Depois dos dados gerais, o cargo da pessoa é escolhido sozinho quando o PDF novo tem um cargo com o
   mesmo nome (`roleKey`); senão a tela pede para escolher.
   - **Outros cargos:** num concurso com mais de um cargo, a caixa "Ler também os outros cargos do concurso" (marcada;
     na tela de começar e em "Ler o novo PDF com IA") faz a leitura seguir, uma etapa por cargo, por cada cargo do
     concurso que o PDF novo traz **com o mesmo nome** (`roleKey`: sem acento, maiúsculas e pontuação). Cada cargo é
     uma chamada pesada na cota de quem lê (o cache do arquivo evita repetir). Se a cota acabar no meio, a leitura
     termina com os cargos já lidos e a tela lista os que faltaram; também lista os que o PDF não traz com o mesmo
     nome e os que não foram pedidos. Esses a pessoa ajusta à mão.

   Terminada a leitura, a página recarrega e mostra a **proposta**: só o que difere dos dados atuais, agrupado em
   Datas, Cargo, Regras da prova e Conteúdo programático (com vários cargos, um grupo por cargo; datas uma vez só, da
   leitura do cargo da pessoa). Cada linha do formulário é `<id do cargo>:<id da mudança>`
   (`readingsFromEdital` → `proposeAll` → `applyProposals`).
   - Datas, vagas, remuneração, mínimo e duração só entram se a IA achou um valor; "não achou" nunca vira "apagar".
   - Blocos casam pelo nome (sem acento nem maiúsculas): bloco mudado, novo ou retirado (retirado só se a IA achou
     algum bloco).
   - Matérias casam pelo nome, ou por nome parecido ou maioria dos tópicos em comum; tópicos casam pelo texto
     normalizado e, sobrando, por semelhança de palavras (≥ 0,6): esses viram "Tópico alterado" e **mantêm o id**.
   - Começam desmarcadas: "Matéria renomeada" e a retirada de uma matéria inteira que a IA não achou (pode ter pulado
     páginas). O resto começa marcado; "Marcar todas"/"Desmarcar todas".
   - "Aplicar as marcadas e concluir" ou "Aplicar e continuar à mão". A action recalcula as propostas no servidor a
     partir dos dados de agora e aplica só os ids marcados, cargo a cargo; tópico novo entra depois do tópico anterior a
     ele no edital novo.
3. **Sem IA** (ou depois de aplicar): "Mudanças registradas até agora" compara a foto do início com os dados de agora,
   com atalhos para editar datas e cargo (`/editar`), conteúdo e regras. A IA indisponível ou o PDF ilegível (só
   imagem) não impedem nada: a retificação segue à mão.
4. **Concluir:** a lista final é sempre foto do início × dados de agora (`diffSnapshots`), com a nota. A função
   `publish_edital_version` publica o rascunho como `edital_version + 1`, troca `exams.edital_path` e
   `edital_sha256` pelos do PDF novo e, na primeira vez, grava o edital anterior como versão publicada (com o PDF
   antigo). Subir `edital_version` dispara o aviso `edital_update` para cada pessoa com o concurso (menos quem publicou), com link para
   `/concursos/<meu>/edital/versoes#versao-N`. A tarefa da IA é apagada.
5. **Cancelar:** o que foi aplicado ou editado durante o rascunho já está nos dados do concurso (os membros já veem).
   Por isso, se a foto do início difere dos dados de agora, o cancelamento simples é recusado e a tela mostra a lista
   do que mudou com duas saídas:
   - **Concluir assim mesmo:** publica a versão com essas mudanças (passo 4), e os membros são avisados;
   - **Desfazer e cancelar:** volta datas, nome, vagas, salário, regras e tópicos à foto do início
     (`planUndo` + `undoToBaseline`). Tópico removido volta (o aposentado é reativado com o mesmo id e as ligações; o
     apagado, que não tinha ligação, é recriado), e tópico criado no rascunho sai pela regra de sempre
     (`remove_edital_topics`: aposentado se tiver ligação). Só cancela se, depois disso, não sobrar diferença.

   Sem diferença, cancela direto. Em todos os casos o rascunho, o PDF novo e a tarefa da IA são apagados. Cargo que
   entrou ou saiu por fora durante o rascunho (nenhuma tela faz isso) não é desfeito: aí só dá para concluir.

## Regras e detalhes

- **Quem:** quem pode editar o concurso (`can_edit_exam`: admin, ou o criador enquanto é privado). Num concurso do
  catálogo, quem não é admin vê "Só a administração registra retificações deste concurso…" com o link para o fórum do
  concurso (sem fila de pedidos). A leitura com IA de um rascunho fica com quem enviou o PDF (a leitura exige o PDF na
  pasta de quem chama).
- **Leitura:** versões publicadas, por quem lê o concurso; rascunhos, só por quem edita. O PDF de cada versão é lido
  por quem lê a versão (policy `editais bucket: readers of an edital version`).
- **Tópico que sai do edital** (pela proposta, pela edição à mão ou por `saveTopics` fora de retificação) passa por
  `remove_edital_topics`: apagado se nada aponta para ele, aposentado (`retired_at`) se há material ou bloco de
  cronograma ligado, de qualquer pessoa. Aposentado não aparece no conteúdo, na cobertura, nas matérias do simulado e
  do banco, no desempenho, nas inéditas nem nas sugestões da IA; aparece em "Retirados do edital" na página Edital, e
  os materiais e blocos continuam ligados. Voltando o mesmo texto na mesma matéria, o aposentado volta (mesmo id).
- **Limpeza dos aposentados:** quando a última ligação de um aposentado sai (material excluído ou desligado do tópico,
  bloco de cronograma apagado, conta excluída), o tópico é apagado na hora, por um gatilho de instrução em
  `material_topics` e `schedule_block_topics` (`delete_unlinked_retired_topics`, `security definer`: quem desliga não
  pode apagar tópico de um concurso do catálogo). A limpeza diária `/api/cron/limpar-uploads` chama a mesma função sem
  lista, para o caso raro de a ligação sair enquanto o tópico era aposentado. Desfazer uma retificação depois disso
  recria o tópico com id novo (não havia mais ligação para preservar).
  Respostas de questões não dependem de tópicos do edital.
- **Textos de "O que mudou"** (exemplos): "Inscrições: até 10/02/2027 → até 20/02/2027", "Data da prova: 15/03/2027 →
  22/03/2027", "Vagas: 120 → 150", "Bloco Conhecimentos Específicos: 70 → 80 questões; peso 1 → 2", "Bloco novo: …",
  "Mínimo no total: 60 → 70 pontos", "Duração: 4 h → 4 h 30 min", "Discursiva: 30 linhas → 40 linhas",
  "Tópico novo em Direito Administrativo: …", "Tópico retirado de …", "Tópico alterado em …: “a” → “b”",
  "Tópico movido de X para Y: …", "Matéria renomeada: X → Y". Com mais de um cargo, o grupo leva o nome do cargo.
- A lista é guardada pronta em `changes` (formato `EditalChange`); entrada num formato desconhecido é ignorada na tela
  (`readChanges`), nunca quebra a página.
- Trocar o PDF pela edição do concurso não apaga um PDF que está no histórico; excluir um concurso privado apaga os PDFs
  de todas as versões; a limpeza de órfãos ignora PDFs de versões.
- A nota é texto puro (até 2000 caracteres), mostrada como texto.

## Arquivos

Ver "Onde". Migrations `supabase/migrations/20261228120000_edital_versions.sql` e
`20261229110000_retired_topics_cleanup.sql` (limpeza dos aposentados).

## Testes

- `src/lib/exams/retification.test.ts`: diferença entre fotos (datas, vagas, blocos, mínimo, duração, discursiva,
  tópicos novos, retirados, alterados, matéria renomeada) com o texto em português; proposta da IA (só diferenças
  reais, "não achou" não apaga, matéria inteira faltando desmarcada, renomeação mantém id); aplicação só do que foi
  marcado, na ordem do edital novo; vários cargos (quais ler, uma leitura por cargo casado pelo nome, datas só no
  cargo da pessoa, os não lidos por cota, os que faltam no PDF, marcação por cargo); desfazer a partir da foto (datas, cargo, regras, tópicos de volta com o mesmo
  id, criados no rascunho removidos, cargo novo ou removido só sinalizado).
- `src/lib/ai/tasks/edital.test.ts`: a leitura guarda os outros cargos pedidos, lê um por etapa depois do escolhido
  (do cache quando há), para na cota com o que leu e marca o resto, e só repete a etapa se a IA estiver fora.
- `tests/integration/edital-versions.test.ts`: aplicar a proposta de dois cargos grava só as linhas marcadas de cada
  um (outra conta não muda nada); outra conta não cria, não lê, não altera nem publica versão de concurso
  alheio; um rascunho por concurso; PDF só na própria pasta; publicar sobe `edital_version`, guarda o PDF original como
  versão 1 e a lista de mudanças; membro de concurso público não vê o rascunho, lê as versões publicadas e o PDF delas
  e recebe o `edital_update` com o link de "O que mudou"; tópico com material de um membro é aposentado (a ligação
  fica) e volta com o mesmo id; sem ligação, é apagado; admin muda regra e tópicos de um concurso público e tenta
  cancelar: o cancelamento simples é recusado, desfazer volta tudo (o tópico com material do membro com o mesmo id) e
  concluir assim mesmo cria a versão e avisa o membro; tópico aposentado com material e bloco de cronograma de um
  membro continua aposentado ao sair o material e é apagado ao sair o bloco; a varredura é só do servidor.

## Limitações

- A IA casa os outros cargos só pelo nome. Cargo renomeado na retificação (ou escrito de outro jeito no PDF novo) não
  é lido: a tela o lista e o admin ajusta à mão antes de concluir (as mudanças entram na mesma versão).
- Retificação que só anexa uma página (sem o edital consolidado): a IA compara essa página com tudo e pode propor
  pouca coisa ou retirar blocos; a pessoa desmarca. Matéria inteira faltando já começa desmarcada.
- Rascunho criado por um admin num concurso privado de outra pessoa não pode ser concluído pelo criador (o PDF está na
  pasta do admin); o admin conclui.
