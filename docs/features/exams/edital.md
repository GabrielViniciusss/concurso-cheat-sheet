# Conteúdo programático, regras da prova e cobertura

## O que faz

Mostra e edita as matérias e os tópicos do cargo, as regras da prova, e quais tópicos têm material (cobertura).

## Onde

`/concursos/[id]/edital` ([page.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/edital/page.tsx)), editores
`topics-editor.tsx` e `rules-editor.tsx`, actions `saveTopics` e `saveRules`.

## Fluxo

- **Conteúdo:** um cartão por matéria, um tópico por linha (dá para colar do edital; `splitTopicLines` tira "1.",
  "-", "•"). Salvar manda tudo; `diffTopics` mantém o id dos tópicos cujo texto não mudou (os materiais ligados
  continuam), tira os que sumiram e insere os novos. Tópico renomeado é tópico novo. Tirar passa por
  `remove_edital_topics`: apaga o tópico sem ligação e **aposenta** o que tem material ou bloco de cronograma ligado (de
  qualquer pessoa); aposentados ficam em "Retirados do edital", abaixo do conteúdo, e voltam (com as ligações) se o
  mesmo texto for salvo de novo na mesma matéria; o aposentado é apagado quando a última ligação sai
  ([retification.md](retification.md)).
- **Retificação:** "Enviar retificação" e "O que mudou no edital" ficam no topo da página ([retification.md](retification.md)).
  Quem não pode editar um concurso do catálogo vê o link para avisar no fórum do concurso.
- **Regras:** blocos (nome, questões, peso, formato múltipla escolha ou certo/errado, desconto por erro, mínimo),
  mínimo total, duração, discursiva (linhas, nota máxima e mínima) e observações. Validado por `examRulesSchema`.
- **Cobertura:** cada tópico lista os materiais ligados (com as seções) ou "Sem material"; contagem por matéria e no
  total; "Só sem material" filtra (`?cobertura=sem-material`). O resumo do concurso mostra a porcentagem.

## Regras e detalhes

- Desconto por erro = fração do peso de uma questão que um erro tira (Cebraspe: 1; sem desconto: 0). O cálculo de
  nota do simulado (etapa 6) depende desse significado.
- `readRules` nunca quebra a página: regra salva num formato antigo vira regras vazias.
- Limites: 60 matérias, 400 tópicos por matéria, 2000 por cargo.
