# 0013 — Cópias privadas do mesmo concurso: o admin publica uma e avisa as outras; nada é juntado sozinho

**Contexto.** Pela [decisão 0006](0006-concurso-manual-privado.md), concurso cadastrado na mão ou lido pela IA fica
privado até um admin publicar, e até a revisão de 2026-12-26 só havia o pedido de quem criou ("Sugerir para o
catálogo"). Se duas pessoas enviam o mesmo edital (o do TJPB, por exemplo), cada uma fica com um concurso privado
separado: sem fórum do concurso em comum e sem o aviso de retificação, que sai para quem está no concurso que teve o
edital atualizado. O dono pediu (item 6 da revisão) que o admin consiga publicar sem esperar o pedido e que as cópias
sejam encaminhadas para o concurso do catálogo.

**Decisão.**
- **Duplicado provável** = mesmo arquivo de edital (`exams.edital_sha256`) **ou** mesmo título e órgão normalizados
  (minúsculas, sem acentos, espaços colapsados: `public.exam_match_key`). A chave mora só no banco; a tela agrupa pelo
  que o banco devolve.
- Tela do admin `/admin/concursos` com os privados de todas as contas, agrupados, e dois botões: **Publicar** (o mesmo
  efeito de aprovar um pedido, inclusive aprovar o pendente; código único em `publishExam`) e, quando o catálogo já
  tem o concurso, **Avisar para entrar no do catálogo** (aviso `catalog_duplicate` a quem criou a cópia, com o link
  da página de entrar, uma vez só por par cópia/catálogo).
- Quem tem a cópia vê, no cabeçalho do concurso, uma linha "Este concurso já está no catálogo" e, em "Sobre o
  concurso", a explicação com **Entrar no do catálogo** (o fluxo "vou fazer esse" de sempre, escolhendo o cargo).
- **Nada é juntado, movido ou apagado sozinho.** A cópia continua até a pessoa excluí-la; o progresso dela não passa
  para o do catálogo.

**Por quê.** O admin é quem confere dados antes de irem para todos (0006); ele vê os duplicados num lugar só e decide
qual vira o do catálogo. A pessoa decide o que fazer com o que já construiu. Título igual não garante que é o mesmo
concurso (edições de anos diferentes costumam ter o mesmo nome), por isso o aviso diz "parece" quando a coincidência
é só de nome, e nada acontece sem alguém olhar.

**Alternativas descartadas.**
- **Juntar as cópias automaticamente** (trocar o `exam_id` do meu concurso para o do catálogo): os cargos e os tópicos
  do edital são outros registros, e cronograma, ligações de materiais aos tópicos e preferências apontam para eles; um
  mapeamento automático de tópicos erraria em silêncio, e com coincidência só de nome juntaria concursos diferentes.
- **Mover o progresso** (copiar cronograma e ligações para o do catálogo): mesmo problema de mapear tópicos, e a
  pessoa perderia o controle do que mudou.
- **Bloquear o cadastro de um concurso que já está no catálogo**: a leitura do edital já oferece entrar no do catálogo
  quando o arquivo é o mesmo; com arquivo diferente (retificação, outro PDF) o bloqueio pararia quem tem motivo para
  cadastrar.
- **Avisar sozinho, sem o admin** (gatilho ao publicar): com a coincidência só de nome, avisaria gente de outro
  concurso; o admin confere antes.
- **Guardar a chave normalizada numa coluna**: mais uma coluna em `exams` para manter; a função imutável com índice
  de expressão nos públicos resolve a busca.

**Consequências.** Por um tempo a pessoa pode ter os dois concursos (a cópia e o do catálogo); o cabeçalho da cópia
mostra a linha até ela dispensá-la, entrar no do catálogo ou excluir a cópia (dispensar entrou em 2026-12-26, migration
`20261228170000`; antes a linha ficava enquanto a cópia existisse). As respostas às questões são por questão, então valem nos dois.
Publicar sem pedido também dispara a sincronização do catálogo no Radar. Migration
`20261228100000_catalog_duplicates.sql`; fluxo em
[../features/exams/publish_and_duplicates.md](../features/exams/publish_and_duplicates.md).
