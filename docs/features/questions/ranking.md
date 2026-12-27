# Ranking

## O que faz

Dois rankings gerais por temporada de 2 meses: **% de acerto** e **questões resolvidas**, contando só a primeira
resposta de cada questão. Critérios definidos pelo dono ([../../status.md](../../status.md)).

## Onde

`/questoes/ranking`; a saída do ranking também fica em `/conta` (seção "Ranking de questões"). Funções SQL
`ranking(kind, max_rows, min_answers)` e `ranking_season()`.

## Fluxo

1. Mostra a temporada ("de 1 de novembro a 31 de dezembro") e a contagem até o fim, em dias e horas (ou horas e
   minutos no último dia), atualizada a cada minuto no navegador.
2. Resume a temporada da pessoa: quantas resolveu, quantas acertou e quanto falta para entrar no ranking de acerto.
3. Duas tabelas (lado a lado no computador) com as 50 primeiras posições e a da pessoa destacada, mesmo fora das 50.
4. "Sair do ranking" / "Voltar ao ranking" (`profiles.ranking_opt_out`): quem sai some para os outros e continua
   vendo os próprios números.

## Regras e detalhes

- **Mínimo de 10 questões na temporada para o ranking de acerto** (`RANKING_MIN_ANSWERS`): definido pelo dono, para
  que 1 acerto em 1 questão não fique em primeiro. Não vale para o de resolvidas.
- Temporadas fixas de 2 meses no horário de Brasília (jan–fev, mar–abr…); ao virar, tudo começa do zero.
- **Só conta o banco compartilhado**, onde ninguém do ranking define o gabarito: questão de prova **publicada**,
  respondida depois da publicação (em conferência, quem enviou ainda pode mudar o gabarito), inédita aprovada e
  questão proposta e aceita pelo admin (`community`), respondida depois da aceitação e **por qualquer pessoa menos o
  autor**, que escreveu o gabarito (migration `20261229100200`,
  [decisão 0016](../../decisions/0016-questao-proposta-aceita-no-banco.md)).
  Questão cadastrada à mão não conta nem para quem a criou: quem cadastra define o gabarito, então dava para subir no
  ranking com questões fáceis (migration `20261228130000`).
- Não contam: questões anuladas (mesmo se anuladas depois da resposta) e as que têm uma denúncia **aceita pelo admin**
  em `/admin/moderacao`, para todos. Denunciar sozinho não muda o ranking: antes, denunciar as questões erradas dava
  100% de acerto ([decisão 0012](../../decisions/0012-denuncia-so-tira-do-ranking-se-aceita.md)). A denúncia tira a
  questão do Desempenho de quem denunciou. Empate no acerto desempata por quantidade.
- Inédita só conta depois que o admin aprova, para todos, inclusive para quem gerou (a resposta dada antes passa a
  contar na aprovação, se for da temporada); recusada nunca conta
  ([decisão 0014](../../decisions/0014-ineditas-com-revisao.md)).
- Aparece o nome de exibição; o id de ninguém sai da função.

## Testes

- `tests/integration/rls-questions.test.ts`: primeira tentativa, saída do ranking; quem erra e denuncia continua com o
  mesmo acerto, não consegue aceitar a própria denúncia nem retirá-la depois de aceita, e a questão sai quando o admin
  aceita; questão cadastrada à mão e respondida pela própria pessoa não muda o ranking dela.
- `src/lib/questions/model.test.ts`: texto da contagem.
- `scripts/smoke.mjs`: a temporada aparece, a pessoa sai do ranking.
