# 0018 — Radar: retificação e prorrogação do Diário Oficial mudam só o item do Radar; prazo no anexo é dito, não adivinhado

**Contexto.** O Radar lê o Diário Oficial dia a dia e só transformava em item o edital que **abre** um concurso
([sync.md](../features/radar/sync.md)). Quando um ato posterior prorrogava, reabria ou retificava as inscrições, o
item continuava com a data antiga (e saía do Radar 30 dias depois dela). E o edital cujo cronograma vem num anexo que
o XML do INlabs não traz (UFR, edital 19, 21/12/2026: o texto manda ao "cronograma (Anexo I)", que não está em
nenhuma das quatro partes do ato) aparecia como "Prazo de inscrição não informado".

**Decisão.**
- **Ato de mudança do prazo** (`douDeadlineUpdate`): tipo, identifica ou começo do texto falam de prorrogação,
  reabertura ou retificação, o texto cita inscrição e "concurso"/"processo seletivo", e dá uma nova data final que não
  é anterior à publicação do ato. Na retificação vale o "leia-se" (lido como um edital de abertura); nos outros, a
  primeira frase que move as inscrições ("ficam prorrogadas as inscrições… até 20 de fevereiro de 2027", "passa a ser
  de 05/01 a 25/01"). Frase sobre isenção, taxa, pagamento, recurso ou prova não conta.
- **Casamento com o item:** mesmo órgão (o de `artCategory`, sem acento e maiúsculas) **e** um número de edital
  citado pelo ato ("206/2026"; "Edital nº 1, de 17 de dezembro de 2026" vira "1/2026"; o número do próprio ato não
  conta) que aparece no título do item, publicado antes do ato. Só com **exatamente um** item: dois itens do mesmo
  órgão com o mesmo número ficam como estão.
- **O que muda:** só o item do Radar (`closes_at`, e `opens_at` quando o ato dá o período inteiro). Cada mudança fica
  em `radar_items.deadline_changes` (ato, tipo, data do Diário Oficial, antes e depois, link) e o cartão mostra a
  última ("Inscrições prorrogadas no Diário Oficial de 12/01/2027 (antes: até 04/02/2027) · ver o ato"). O mesmo ato
  não se aplica duas vezes.
- **Dados de concurso do site não mudam.** Item do Diário Oficial não tem ligação com concurso do site: `exam_id` só
  existe nos itens do catálogo, e "Vou fazer esse" num item do DOU cria um concurso privado preenchido, sem guardar de
  onde veio. Um concurso do catálogo muda de prazo pela retificação do admin, que registra versão e avisa os membros
  ([0015](0015-retificacao-em-versoes-e-topicos-aposentados.md)); o item do catálogo no Radar segue na sincronização
  seguinte.
- **Prazo no anexo:** sem período lido e com o texto mandando as inscrições ao cronograma/anexo, o item ganha
  `deadline_in_annex` e o cartão diz "Prazo de inscrição no cronograma (anexo) do edital: confira no Diário Oficial ou
  no site das inscrições". O site das inscrições (`registration_url`) é o primeiro endereço numa frase sobre
  inscrição que não fala de taxa, pagamento, GRU ou isenção, e vira o botão "Site das inscrições" em qualquer item.
  Um ato de mudança posterior com a data preenche o prazo e tira a marca.

**Alternativas descartadas.**
- **Escrever a nova data no concurso do catálogo** quando o órgão e o número parecessem os mesmos: dado de quem estuda
  mudado por regex, sem versão nem aviso, e um casamento errado mudaria o prazo de outro concurso. Se algum dia valer a
  pena, o caminho é uma sugestão ao admin, não a escrita.
- **Casar só pelo órgão, ou pelo número de edital sozinho:** universidades publicam vários editais por mês; números
  se repetem entre órgãos.
- **Usar a IA para ler os atos de mudança:** o cron não tem usuário para descontar cota (regra do Radar), e os atos
  são curtos e repetitivos.
- **Buscar o anexo fora do Diário Oficial** (site da universidade): cada órgão publica de um jeito, e o Radar só lê
  fontes que podem ser lidas automaticamente.

**Consequências.**
- Migration `20261229110100_radar_deadline_updates.sql` (`deadline_changes`, `deadline_in_annex`,
  `registration_url`); só o servidor escreve, como no resto de `radar_items`.
- O ato de mudança precisa sair num dia em que o cron rodou e com o item ainda no Radar (até 30 dias depois do fim das
  inscrições). Nos três dias reais medidos não houve nenhum ato desses: a regra foi escrita sobre textos sintéticos
  no formato dos reais e deve ser conferida quando aparecerem prorrogações de verdade.
