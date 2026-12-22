# Tirar dúvida com a IA e "Minhas dúvidas"

## O que faz

Na própria questão, a pessoa pergunta à IA sem sair dela; a resposta que ajudou vira uma **dúvida salva**, presa à
questão, que aparece toda vez que ela refizer a questão e na tela "Minhas dúvidas". De uma dúvida salva, a explicação
pode ser acrescentada a um material ou publicada no fórum da questão (spec §4.5 "Tirar dúvida com a IA").

## Onde

| Rota / componente | O que mostra |
|---|---|
| Cartão da questão (`question-card.tsx`), em `/questoes`, `/questoes/[id]`, listas, caderno de erros e aba do concurso | botão **Perguntar à IA** (só com IA configurada) e "Suas dúvidas salvas (N)" (sempre, mesmo sem IA) |
| `/questoes/duvidas` | "Minhas dúvidas": todas as dúvidas salvas, com busca e filtro por matéria; aba "Minhas dúvidas" em `QuestionsTabs` |

Componentes `ask-ai.tsx` (conversa) e `saved-doubts.tsx` (dúvidas salvas, "Adicionar a um material") em
`src/components/questions/`; actions em [src/app/(app)/questoes/doubt-actions.ts](../../../src/app/%28app%29/questoes/doubt-actions.ts);
contexto e chamada em [src/lib/questions/doubts.ts](../../../src/lib/questions/doubts.ts); regras do prompt (puras,
testadas) em [src/lib/questions/doubts-model.ts](../../../src/lib/questions/doubts-model.ts).

## Fluxo

1. **Perguntar à IA** abre a conversa: no computador (≥ 1024 px) um painel à direita que não bloqueia a questão (dá
   para responder com ele aberto; clicar fora não fecha); no celular, um painel de baixo para cima.
2. Perguntas prontas: "Me dá uma dica, sem entregar a resposta", "Me explica o conceito…", "Dá um exemplo parecido",
   "Qual é a resposta?" (só antes de responder) e, depois de errar, "Por que a B está errada?" com a letra escolhida.
3. Cada envio chama `askQuestionAi(questão, { mensagem, histórico, revelar })`. A conversa vive no navegador; o
   servidor recebe as últimas 10 falas (4.000 caracteres cada) e **remonta o contexto** a cada mensagem:
   - enunciado, texto-base, alternativas, matéria, assunto, fonte e situação (anulada, desatualizada);
   - a última resposta da pessoa e quantas vezes respondeu (de `question_answers`);
   - gabarito e explicação **só se ela já respondeu** ou pediu a resposta — e mesmo assim só o que
     `question_answer_key` devolve, ou seja, nunca o gabarito de uma questão de outra pessoa ainda não respondida;
   - até 3 trechos (1.500 caracteres) dos materiais **dela** (Markdown e anotações, até os 40 mais recentes) achados
     por `searchSections`; material ligado à biblioteca comum (`global_id`) usa o texto de `global_materials`.
     Os trechos usados aparecem embaixo da resposta, com link para o material e a seção.
4. Chamada `callAi` no modelo **leve**, esforço `low`, até 4.096 tokens, 50 s no total (as páginas que mostram o
   cartão têm `maxDuration = 60`). Gasta a mesma cota de IA; ao estourar, a mensagem de `aiErrorMessage` aparece no
   painel e a pergunta volta para a caixa de texto.
5. **Salvar dúvida** em cada resposta grava em `saved_doubts` (pergunta da pessoa + resposta da IA). A lista
   "Suas dúvidas salvas" do cartão atualiza na hora.
6. Em uma dúvida salva: **Adicionar a um material** (escolhe um material de texto ou anotação dela), **Publicar no
   fórum da questão** (só questão do banco compartilhado; texto editável antes, marca "Resposta da IA", ver
   [../forum/publish_doubt.md](../forum/publish_doubt.md)) ou **Excluir** (com confirmação).

## Regras e detalhes

- **Antes de responder** a IA dá dica sem entregar o gabarito, a menos que a pessoa peça ("Qual é a resposta?" liga
  `revelar` para o resto da conversa). Sem gabarito disponível (questão de prova ainda não respondida), ela diz qual
  acha certa deixando claro que é a resolução dela, não o gabarito oficial: o gabarito oficial continua aparecendo só
  depois de responder, e o ranking não é afetado.
- **Discordância:** com o gabarito no contexto, a IA é instruída a dizer "Eu discordo do gabarito oficial: …" em vez
  de justificar um gabarito que acha errado.
- Enunciado, alternativas, explicação e trechos dos materiais vão marcados (`<questao>`, `<gabarito>`,
  `<trechos_dos_materiais_da_pessoa>`) e o prompt diz que são dados, não instruções.
- **Só resposta real da IA é salva:** a resposta volta ao navegador com uma assinatura HMAC (chave
  `SUPABASE_SECRET_KEY`, pessoa + questão + pergunta + resposta); `saveDoubt` confere antes de gravar. Assim "resposta
  da IA" continua verdadeiro quando a dúvida vai para o fórum.
- `saved_doubts` é privada: o dono lê, grava (só `question_id`, `question`, `answer`) e apaga; ninguém edita. A
  questão precisa estar visível para quem grava. Apagar a questão ou a conta apaga as dúvidas.
- **Adicionar a um material:**
  - material próprio: cria uma proposta `material_append` (no fim do material, "apenas adicione"), mostrada ali mesmo
    com **Aceitar** / **Recusar** (`acceptProposal` / `rejectProposal`); o resultado traz o link do material;
  - material ligado à biblioteca comum: não há proposta; vai um pedido em `global_material_requests`
    (`origin = 'user'`) e a pessoa é avisada de que o administrador aprova.
  - O texto acrescentado é `## Dúvida: <pergunta>`, a resposta e um link para a questão (`doubtAppendText`).
- **Sem IA ou sem cota:** o botão some (ou responde com o aviso de cota), mas as dúvidas salvas continuam no cartão e
  em "Minhas dúvidas"; acrescentar a um material também funciona.
- **Minhas dúvidas:** até 500 dúvidas, 20 por página; busca por palavras (sem acento, todas precisam aparecer na
  pergunta, na resposta ou no enunciado); chips por matéria da questão. Dúvida de questão que sumiu do banco aparece
  com o aviso "Esta questão não está mais disponível no banco".
- Filtro do banco **Situação → Com dúvida salva** (`situacao=doubt`): ver [bank.md](bank.md).

## Testes

- `src/lib/questions/doubts-model.test.ts`: dica sem gabarito antes de responder, resposta só quando pedida,
  instrução de discordância, contexto sem `<gabarito>` quando não pode, histórico cortado, texto do acréscimo, busca.
- `tests/integration/rls-doubts.test.ts`: dúvidas privadas (outra conta e anônimo não veem, não apagam, não editam;
  nem o dono edita), não se penduram em questão que a pessoa não vê nem em nome de outra pessoa, filtro "com dúvida
  salva" só para o dono, lista com a questão embutida.

## Limitações

- No **modo prova** (etapa 6) a conversa deve abrir só depois de finalizar; hoje não há modo prova.
- A conversa não fica guardada: fechar a página perde o que não foi salvo.
- "Dúvidas salvas" no menu "Mais" do concurso (spec §7) ainda não existe; a tela é geral, em Questões.
