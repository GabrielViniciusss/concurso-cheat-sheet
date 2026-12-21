# Ligações com concursos e tópicos

## O que faz

Escolhe em quais concursos o material aparece e quais tópicos do edital ele cobre, com as seções exatas.

## Onde

`/materiais/[id]/ligar` (`LinksForm`, action `saveLinks`).

## Fluxo

1. Um cartão por concurso da pessoa; marcar o concurso mostra os tópicos dele, agrupados por matéria.
2. Cada tópico marcado aceita "Seções" (`1, 3-5`; vazio = material inteiro). A página lista as seções do material
   para ajudar.
3. Salvar compara com o que existe e só insere, apaga ou atualiza a diferença. Seção inválida volta com erro no
   campo.

## Regras e detalhes

- Só concursos e materiais da própria pessoa; tópico precisa ser legível por ela (RLS).
- Seções ficam normalizadas ("1, 3 a 5"). A cobertura do edital conta tópicos com pelo menos um material.
