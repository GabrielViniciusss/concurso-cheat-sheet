# Resolver e marcar questões

## O que faz

Responder, ver certo ou errado com o gabarito e a explicação, marcar (difícil, revisar, favorita), anotar,
reportar, e cadastrar questões próprias (spec §4.5 "Resolver" e "Marcar a questão").

## Onde

| Rota | O que mostra |
|---|---|
| `/questoes/[id]` | a questão, com anotação, "Adicionar a uma lista", "Reportar problema", link da prova oficial e "Fórum (N)" (só banco compartilhado, ver [../forum/question_forum.md](../forum/question_forum.md)) |
| `/questoes/nova` | cadastrar questão própria (múltipla escolha ou certo/errado) |
| `/questoes/[id]/editar` | editar questão própria (o formato não muda: as respostas dependem dele) |

Componentes `question-card.tsx`, `answer-panel.tsx`, `mark-buttons.tsx`, `question-body.tsx`, `figure-crop.tsx`,
`question-tools.tsx`, `manual-question-form.tsx`, `ask-ai.tsx` e `saved-doubts.tsx` em `src/components/questions/`;
actions em [src/app/(app)/questoes/actions.ts](../../../src/app/%28app%29/questoes/actions.ts) e, para a IA,
[doubt-actions.ts](../../../src/app/%28app%29/questoes/doubt-actions.ts).

## Fluxo

1. Escolhe a alternativa e toca em **Responder**. `answerQuestion` grava em `question_answers`; o banco corrige
   (`grade_answer`) e só então `question_answer_key` devolve gabarito e explicação.
2. As alternativas travam: a certa em verde, a escolhida errada em vermelho; "Você acertou!", "Você errou. Gabarito:
   B." ou "Questão anulada: não conta acerto nem erro". A explicação, se houver, fica num bloco que abre.
3. **Responder de novo** destrava. Só a primeira resposta de todas conta para o ranking e para a estatística.
4. Marcas: um toque em Difícil, Revisar ou Favorita, antes ou depois de responder (otimista; volta atrás se falhar).
5. Estatística anônima no pé: quantas pessoas responderam, % que acertou de primeira e quantas marcaram difícil.
6. Questão já respondida aparece no banco com a última resposta e o gabarito.
7. **Perguntar à IA** (com IA configurada) abre a conversa ao lado da questão no computador e num painel no
   celular; a resposta pode ser salva como dúvida, que fica presa à questão ("Suas dúvidas salvas (N)", mesmo sem
   IA). Ver [doubts.md](doubts.md).

## Questões próprias

- Privadas (`origin = manual`, `owner_id`). Enunciado, alternativas e explicação em **Markdown** de verdade
  (inclusive código). Matéria e assunto por nome (`ensure_subject`/`ensure_subject_topic`).
- **Propor ao banco** preenche `proposed_at`; a questão continua privada e editável até a revisão do admin (aba
  "Propostas" de `/admin/moderacao`, [decisão 0016](../../decisions/0016-questao-proposta-aceita-no-banco.md)):
  - **aceita**: a mesma questão entra no banco de todos com o selo "Da comunidade" e "Proposta por <nome>, conferida
    por um administrador"; respostas, listas, marcas e dúvidas do autor continuam ligadas a ela; o autor não edita
    mais nem exclui (vê "Você propôs esta questão e ela está no banco de todos…");
  - **recusada**: continua privada, `proposed_at` volta a vazio e a página diz "Sua proposta ao banco foi recusada em
    <data>. Você pode editar e propor de novo.";
  - nos dois casos o autor recebe o aviso `question_proposal`. Se o autor editar depois que o admin abriu a página, a
    decisão é recusada ("O autor mudou a questão…") e o admin confere a versão nova.
- Excluir pede confirmação e leva as respostas junto.

## Regras e detalhes

- Reportar uma questão (`question_reports`, uma vez por pessoa) tira a questão do Desempenho dessa pessoa e manda
  para a revisão do admin; do ranking, só sai se o admin aceitar a denúncia (decisão 0012). Não aparece para quem é dono da própria questão.
- Admin vê "Ocultar do banco" e o link "Moderação" na página da questão; as denúncias ficam em `/admin/moderacao`
  ([../forum/moderation.md](../forum/moderation.md)).
- O texto-base fica recolhido quando é longo; a figura ou formatação aparece como recorte da página da prova.
- **Divergência da IA:** se a questão tem a flag `ai_divergence` (a classificação com IA discordou do gabarito, ver
  [ai_classification.md](ai_classification.md)), depois de responder aparece "A IA discorda do gabarito oficial:
  confira a explicação."
- **Inéditas** (`origin = ai`): selo "Inédita", "No estilo <banca>" (`questions.banca_id`) e "Baseada em: …"
  (`questions.ai_basis`), na linha de fonte do cartão (página da questão, listas, banco e fórum). Enquanto o admin
  não revisa (`review_status = 'pending'`), o selo é "Inédita, não revisada", em marca-texto, com "Só você a vê até
  um administrador revisar." para quem gerou ("Aguardando revisão." para o admin). Recusada: "Inédita recusada na
  revisão" e "Só você a vê: o gabarito ou o enunciado podem ter problema." Sem fórum até a aprovação. O admin vê
  "Aprovar inédita" e "Recusar" no quadro de administração da página da questão
  ([decisão 0014](../../decisions/0014-ineditas-com-revisao.md)).

## Testes

- `scripts/smoke.mjs`: cadastra questão própria, erra, vê o gabarito, marca como difícil.
- `tests/integration/rls-questions.test.ts`: gabarito só depois de responder, correção no servidor, C/E em
  certo/errado, marcas privadas, números anônimos, denúncia.
