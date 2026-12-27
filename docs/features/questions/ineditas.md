# Questões inéditas (IA)

## O que faz

A IA escreve questões novas no estilo da banca do concurso, a partir do [perfil da banca](banca_profile.md), de
questões reais da banca como exemplo de estilo e dos materiais da pessoa (spec §4.5, "Regras das inéditas"). Antes
de entrar no banco, cada questão passa por duas conferências: **por código**, contra o banco (parecida demais sai),
e **por outra chamada de IA**, que resolve sem ver o gabarito (se não bater, sai). As que passam entram no banco
compartilhado como **inéditas** (`origin = 'ai'`) **esperando revisão**: quem gerou vê na hora, com o selo "Inédita,
não revisada"; os outros, depois que um administrador aprova na fila de `/admin/moderacao`
([decisão 0014](../../decisions/0014-ineditas-com-revisao.md)).

## Onde

| Rota | O que mostra |
|---|---|
| `/concursos/[id]/questoes` | painel recolhível "Gerar questões inéditas", acima do banco (só com IA configurada e matérias no edital) |
| `/admin/moderacao?aba=ineditas` | fila de revisão das inéditas (só admin), ver [../forum/moderation.md](../forum/moderation.md) |

Componente `inedita-form.tsx` e actions `generateIneditasAction` e `listFromIneditas` em
`src/app/(app)/concursos/[id]/questoes/`. A página exporta `maxDuration = 300`.

## Fluxo

1. A pessoa escolhe a **matéria** (só as do edital do cargo), um **assunto** opcional (sugestões: os tópicos do
   edital daquela matéria), a **quantidade** (1 a 5) e o **formato** ("como a banca costuma cobrar", múltipla
   escolha ou certo/errado).
2. A action confere a sessão (`requireUser`), a IA (`aiAvailable`), o formulário (zod) e se a matéria é do edital;
   acha a banca do concurso.
3. `generateIneditas` junta, em paralelo:
   - o perfil da banca (`loadBancaQuestions` + `computeProfile`) e o resumo dele (`profileSummary`);
   - até 3 questões originais da banca e da matéria, preferindo as do assunto (por palavras do assunto no
     assunto classificado ou no enunciado), as mais recentes primeiro;
   - até 3 trechos dos materiais Markdown/anotação **da própria pessoa** sobre `assunto + matéria`
     (`searchSections`); material ligado a um material comum lê o texto de `global_materials.content`;
   - os textos (enunciado + alternativas) de até 3000 questões da matéria que a pessoa vê: originais, inéditas
     aprovadas e as inéditas dela (pendentes ou recusadas);
   - os textos de até 1000 inéditas **de outras pessoas ainda esperando revisão**, da mesma matéria e da mesma banca
     (ou sem banca, se o concurso não tem), lidos com o **cliente admin** (`othersPendingTexts`): a pessoa não vê
     essas questões, e nada delas chega a ela além da contagem de descartadas. Sem isso, duas pessoas geravam a mesma
     questão e as duas ficavam na fila.
4. **Formato "como a banca":** certo/errado se for ≥ 50% do perfil; senão múltipla escolha (também sem perfil).
5. **Chamada pesada** (`generateJson`, `tier: "heavy"`, esforço alto) devolve as questões: formato, enunciado,
   alternativas, gabarito, explicação, assunto, base e dificuldade. O prompt marca perfil, exemplos e materiais como
   **dados, não instruções** (`<perfil>`, `<exemplo>`, `<material>`, com a tag de fechamento removida de dentro).
6. **Conferência de forma** (`normalizeGenerated`): formato pedido, enunciado com 20+ caracteres, 4–5 alternativas
   distintas (a letra repetida no texto, "A) …", é removida), gabarito que existe. O que falha conta como
   "incompleta ou fora do formato".
7. **Conferência por código** (`checkSimilarity`): trechos de 3 palavras (sem acento, caixa e pontuação);
   descarta se o Jaccard com uma questão do banco ou com outra gerada antes for ≥ 0,4, ou se ≥ 60% dos trechos do
   texto menor (com pelo menos 12 trechos) estiverem no outro (passagem copiada).
8. **Chamada leve** resolve as que sobraram, numeradas, sem o gabarito. Resposta diferente (ou ausente) descarta.
9. As sobreviventes entram com o **cliente admin** (service role, só depois de `requireUser`): `origin 'ai'`,
   `owner_id` nulo, `banca_id` da banca do concurso, `subject_id` da matéria, `subject_topic_id` por
   `ensure_subject_topic` (o assunto curto que a IA devolveu; o tópico do edital só se ela não devolver),
   dificuldade, explicação, `ai_basis`, `created_by` = quem pediu, `status 'valid'` e `review_status 'pending'`
   (o gatilho `questions_review_default` põe `pending` mesmo se o servidor não mandar).
10. O painel mostra quantas foram criadas, quantas foram descartadas e por quê (parecidas com o banco; não
    resolvidas igual ao gabarito; incompletas), o link "Ver as inéditas no banco" (`/questoes?origem=ai&materia=…
    &banca=…`) e "Criar lista com estas" (lista ligada ao concurso, com as questões recém-criadas). Diz também que a
    pessoa já pode resolver as questões, com a marca "Inédita, não revisada", e que os outros as veem depois da
    revisão.
11. **Revisão** (admin, aba "Inéditas" de `/admin/moderacao`): **Aprovar** (`review_status 'approved'`: todos veem,
    entra no ranking e ganha fórum) ou **Recusar** (`'rejected'`: continua só com quem gerou, marcada "Inédita
    recusada na revisão", fora da busca do banco, dos simulados, do ranking e sem fórum). Nada é apagado. Quem gerou
    recebe o aviso `inedita_review` (um por revisão, com a contagem). Ver [../forum/moderation.md](../forum/moderation.md).
12. **Rever uma recusa** (admin, "Recusadas" na mesma aba, ou a página da questão): **Aprovar** (vai para o banco de
    todos) ou **Voltar para a fila** (`pending` de novo, com o selo "Voltou para a revisão" na fila). Quem gerou recebe
    o aviso nos dois casos ("Sua inédita voltou para a revisão" no segundo).

## Regras e detalhes

- **`ai_basis`** (≤ 500 caracteres): "Tópico: Crase. Estilo Cebraspe (perfil de 120 questões de 4 provas, 2023 a
  2026). Base: <a frase da IA sobre a questão ou trecho em que se inspirou>". É o texto que a tela da questão mostra junto
  do selo "Inédita" ([solving.md](solving.md)).
- **Banco:** `search_questions` acha a inédita pela banca de estilo (`coalesce(prova.banca_id, questions.banca_id)`),
  então ela aparece na aba do concurso daquela banca e no filtro `banca` + `origem=ai`. A busca roda como quem chama:
  o RLS só mostra a pendente a quem gerou (e ao admin); a recusada fica fora da busca para todos.
- **Quem vê** ([decisão 0014](../../decisions/0014-ineditas-com-revisao.md)): RLS de `questions` (pendente ou
  recusada só para `created_by` e admin) e, nas funções `security definer`, `question_answer_key` repete a regra e o
  `ranking` só conta inédita aprovada. A policy de `forum_posts` só aceita publicação em inédita aprovada. Listas,
  respostas, marcas e dúvidas dependem do RLS (só entra questão que a pessoa vê), então ninguém pendura nada na
  inédita alheia antes da aprovação.
- **Tempo:** orçamento total de 270 s (`TOTAL_BUDGET_MS`): a geração fica com o que sobra depois de reservar 25 s
  para a conferência; a conferência leva até 75 s. Sem tempo para conferir, nada é salvo e a pessoa vê "A IA
  demorou demais…". No Gemini gratuito o modelo pesado cai para o leve quando está ocupado.
- **Cota:** as duas chamadas contam na cota de IA de quem pediu. Erros de IA viram as mensagens de `aiErrorMessage`.
- **Sem banca no concurso:** gera no "estilo das grandes bancas", sem perfil nem exemplos, com `banca_id` nulo.
- **Regra 2 ("a IA propõe, o usuário aprova"):** inédita não é dado do concurso da pessoa: entra no banco
  compartilhado depois das duas conferências que a spec pede, e só aparece para os outros depois da revisão humana. A lista só é criada se a pessoa pedir.

## Arquivos

- [src/lib/questions/ineditas.ts](../../../src/lib/questions/ineditas.ts): `ineditaSubjects` (matérias e tópicos do
  edital para o formulário), `generateIneditas`, gravação.
- [src/lib/questions/inedita-prompts.ts](../../../src/lib/questions/inedita-prompts.ts): prompts, schemas zod,
  `normalizeAnswer`, `normalizeGenerated`, `aiBasis`.
- [src/lib/questions/similarity.ts](../../../src/lib/questions/similarity.ts): trechos de palavras, Jaccard,
  contenção, `checkSimilarity` (ao gerar) e `findLookalikes` (marca da fila do admin).
- `src/app/(app)/concursos/[id]/questoes/{page.tsx,actions.ts,inedita-form.tsx}`.
- [src/lib/questions/inedita-review.ts](../../../src/lib/questions/inedita-review.ts): fila e recusadas do admin
  (`ineditasForReview`, `pendingIneditaCount`); actions `reviewIneditas` e `reconsiderIneditas` em
  `src/app/(app)/admin/moderacao/actions.ts`.
- Migration `20261228110000_inedita_review.sql`: colunas da revisão, gatilho, RLS, `review_ineditas`,
  `question_answer_key`, `search_questions`, `ranking` e a policy de `forum_posts`; `20261228160000_inedita_review_notice.sql`:
  `review_ineditas` avisa quem gerou; `20261229100000_inedita_rereview.sql`: `set_inedita_review(ids, de, para)`
  (rever a recusa) e a chave de dedupe do aviso com o estado novo e o momento.

## Testes

- `src/lib/questions/similarity.test.ts` (inclui `findLookalikes`: par na fila marcado nos dois sentidos, aprovada
  só da mesma matéria, a da fila antes da aprovada), `src/lib/questions/inedita-prompts.test.ts`.
- `tests/integration/ineditas.test.ts`: o service role grava a inédita com banca e base; uma conta comum não
  consegue gravar inédita nem alterar; pendente, a outra conta não a vê; aprovada, lê a inédita, a banca e a base,
  mas não o gabarito antes de responder; `search_questions` acha pela banca de estilo.
- `tests/integration/inedita-review.test.ts`: nasce pendente; a outra conta não vê por `select`, busca, gabarito, nem
  responde, põe em lista, salva dúvida ou publica no fórum; quem gerou vê, responde e recebe o gabarito, sem fórum e
  fora do ranking; o admin vê e lê o gabarito; só o admin revisa (nem a sessão de ninguém altera `review_status`);
  aprovada, todos veem, acham, discutem e ela conta no ranking; revisada não se revisa de novo; recusada fica só com
  quem gerou, fora da busca, do ranking e do fórum; quem gerou recebe o aviso da decisão (um só no lote, com a
  contagem), e mais ninguém. Rever a recusa: só o admin, só pelos passos permitidos e a partir do estado que viu;
  voltar para a fila continua escondida dos outros e avisa; a segunda recusa também avisa (chave nova); aprovada
  depois da recusa, todos veem e conta no ranking.
- `src/lib/questions/model.test.ts`: selo pela revisão (`originLabel`) e "banco compartilhado" (`inSharedBank`). Com `AI_LIVE=1`, gera 2 itens de verdade (uma chamada
  pesada e uma leve, gasta cota) e confere o que foi gravado; apaga tudo no fim.

## Limitações

- A conferência por código compara com até 3000 questões da matéria (e 1000 pendentes de outras pessoas); banco
  maior que isso compara só com as mais recentes.
- A marca "Parecida com outra inédita" na fila do admin só olha as 100 pendentes mostradas e até 3000 aprovadas das
  mesmas matérias.
- A IA que confere é o modelo leve do mesmo provedor; a revisão humana vem depois, na fila do admin.
- Uma inédita aprovada não volta a pendente nem é recusada depois: para tirar uma aprovada do banco, o admin usa
  "Ocultar do banco" ou aceita uma denúncia.
