# Fórum do concurso

## O que faz

Tópicos sobre um concurso do catálogo (edital, prova, dicas de estudo, convocação), compartilhados por todos que o
acompanham, com filtro por cargo (spec §4.9).

## Onde

| Rota | O que mostra |
|---|---|
| `/concursos/[id]/forum` | lista de tópicos: título, começo do texto, autor, cargo, respostas, úteis, última atividade; filtro por cargo; ordem; "Novo tópico" |
| `/concursos/[id]/forum/novo` | formulário: título (3–200), cargo (opcional; padrão "Todos os cargos"), texto em Markdown com a aba "Ver" |
| `/forum/[postId]` | o tópico com as respostas, o formulário de resposta sempre aberto embaixo e as mesmas ações do fórum da questão |

`[id]` é o "meu concurso" (`user_exams.id`); o fórum é do concurso do catálogo (`exams.id`), o mesmo para todos.
Páginas em `src/app/(app)/concursos/[id]/forum/` e `src/app/(app)/forum/[postId]/`.

## Fluxo

1. Concurso cadastrado à mão (privado): estado vazio "Fórum só para concursos do catálogo" com o botão **Sugerir para
   o catálogo**, que leva à seção de pedido em `/concursos/[id]/sobre`. Aprovado o pedido, o fórum abre.
2. Filtro por cargo (só aparece com mais de um cargo): começa no cargo da pessoa; "Todos os cargos" mostra tudo
   (`?cargo=todos`). Tópicos sem cargo aparecem em todos os filtros.
3. **Recentes | Mais úteis** (padrão: recentes, pela última atividade); fixados sempre primeiro; 50 tópicos por vez,
   com **Carregar mais** (`?pagina=`). O filtro de cargo é feito no banco (`forum_thread_page`); sem tópico no cargo,
   `examHasTopics` separa "Nenhum tópico ainda" de "Nenhum tópico deste cargo".
4. **Novo tópico** publica e abre `/forum/<id>`.
5. Na página do tópico: o título vira o cabeçalho; "Fórum do concurso" volta para o fórum do meu concurso daquele
   concurso (ou para o Radar, se a pessoa não o acompanha). O autor que apaga o tópico volta para a lista.
6. `/forum/<id>` de uma resposta redireciona para `/forum/<raiz>#p-<id>`; de uma publicação de questão, para
   `/questoes/<questão>/forum#p-<id>`.

## Regras e detalhes

- O cargo escolhido precisa ser do mesmo concurso (a action confere; a chave estrangeira sozinha aceitaria qualquer
  cargo).
- Tópico oculto pela moderação: some da lista dos outros e a página dá 404 para eles.
- Tópico apagado sem respostas some da lista; com respostas, aparece como "Publicação apagada".

## Testes

Ver [README.md](README.md#testes).

## Limitações

- Sem busca; até 2000 tópicos na tela (40 páginas).
- A entrada "Fórum" no menu do concurso depende de `examNav` em `src/components/app-shell/nav-items.ts`.
