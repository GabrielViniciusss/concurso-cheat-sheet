# Editar um dia

## O que faz

Muda título e tipo do dia, cria, edita, reordena e exclui blocos com leituras e tópicos do edital; adiciona e
exclui dias.

## Onde

`/concursos/[id]/cronograma/[dia]` ([page.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/cronograma/%5Bdia%5D/page.tsx),
`block-form.tsx`, `session-form.tsx`); "Adicionar um dia" na lateral de `/concursos/[id]/cronograma`. Actions
`saveSession`, `deleteSession`, `addSession`, `saveBlock`, `deleteBlock`, `moveBlock`, `setBlockDone`.

## Fluxo

- **O dia:** título e tipo (Estudo, Simulado, Revisão, Folga). Folga esconde os blocos.
- **Blocos:** cada um num painel recolhido com resumo das leituras; aberto, o mesmo formulário do novo bloco, mais
  Subir/Descer e Excluir (com confirmação). Até 3 por dia; o formulário de novo bloco some ao chegar a 3.
- **Formulário do bloco:** matéria (com sugestões das matérias do edital e das já usadas), título, foco, **tópicos
  do edital** (marcar um tópico preenche a matéria se vazia e acrescenta os materiais ligados a ele como leituras,
  com as seções da ligação) e **leituras** (material — os do concurso primeiro —, seções "1, 3-5", observação; até
  10). Salvar troca as leituras e os tópicos do bloco pelos do formulário. O novo bloco se limpa depois de
  adicionado.
- **Adicionar um dia:** data, título opcional e tipo; data repetida dá erro e aponta para o dia existente. Serve para
  estender o plano ou marcar um simulado.
- **Excluir o dia** (com confirmação) leva os blocos junto.

## Regras e detalhes

- Seções são validadas no formato (`parseSectionList`); números que não existem no material só não aparecem
  destacados no leitor.
- Material de outra pessoa é recusado pelo banco (chave composta), com mensagem própria.
- Vários formulários na mesma página: os campos usam ids próprios (`useId`) para os rótulos apontarem certo.

## Testes

Smoke "editar um dia: novo bloco com leitura"; RLS em `rls-schedules.test.ts`.
