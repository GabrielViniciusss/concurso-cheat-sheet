# Fórum da questão

## O que faz

Uma discussão por questão do banco compartilhado, a mesma para todo mundo que a resolve, em qualquer concurso
(spec §4.9). Inédita só tem fórum depois que o admin aprova: antes, a página diz "O fórum abre depois da revisão"
(recusada: "Esta inédita não tem fórum"), e a policy de `forum_posts` recusa a publicação
([decisão 0014](../../decisions/0014-ineditas-com-revisao.md)). Para não entregar a resposta, fica escondida até a pessoa responder.

## Onde

| Rota / componente | O que mostra |
|---|---|
| `/questoes/[id]` | cartão "Fórum (N)" logo abaixo da questão (N = discussões não apagadas que a pessoa vê); só em questão do banco compartilhado |
| `/questoes/[id]/forum` | a questão resumida (fonte + começo do enunciado), "Nova publicação", as discussões com respostas |

Página em [src/app/(app)/questoes/[id]/forum/page.tsx](../../../src/app/%28app%29/questoes/%5Bid%5D/forum/page.tsx);
componentes `ForumThreadView` (`thread.tsx`) e `NewQuestionPostForm` (`post-forms.tsx`) em `src/components/forum/`.

## Fluxo

1. Sem resposta à questão (nenhuma linha em `question_answers`) e sem publicação própria nesse fórum, a página mostra
   "Responda antes de ver o fórum" com **Responder a questão** e **Mostrar mesmo assim** (`?mostrar=1`). Quem já
   publicou ali vê direto, para o aviso de resposta abrir a conversa.
2. **Nova publicação**: Markdown com a aba "Ver"; ao publicar, o formulário limpa e a publicação entra na lista.
3. Cada discussão: a publicação raiz e as respostas (um nível, mais antigas primeiro). Em cada publicação: nome de
   exibição, data, "editado", selos "Fixado", "Resposta da IA" e (para o autor e o admin) "Oculta pela moderação".
4. Ações:
   - **Útil (N)**: liga e desliga, na hora (otimista); na própria publicação só aparece a contagem;
   - **Responder**: abre o formulário embaixo da discussão (responder a uma resposta também vai para a mesma raiz);
   - **Editar** / **Apagar** (com confirmação): só o autor; apagar deixa "Publicação apagada por quem escreveu" se
     houver respostas;
   - **Denunciar** (motivo de 3 a 1000 caracteres): qualquer outra pessoa, uma vez;
   - admin: **Ocultar/Mostrar** e, na raiz, **Fixar/Desafixar**.
5. **Mais úteis | Recentes** (padrão: mais úteis), fixadas sempre primeiro; 50 discussões por vez, com **Carregar
   mais** (`?pagina=`), ver [README.md](README.md#regras-que-valem-para-tudo).
6. Link para uma publicação (`#p-<id>`, como o aviso de resposta) de uma discussão fora das páginas carregadas: o
   componente `ForumAnchorRecovery` troca o endereço por `?post=<id>#p-<id>`, e a página acrescenta essa discussão
   no fim da lista (`questionForum(…, focusPostId)`).

## Regras e detalhes

- Questão cadastrada por alguém (`owner_id` preenchido): sem entrada na questão; a rota mostra "Esta questão não tem
  fórum".
- Erros do banco viram mensagens (`forumErrorMessage`): limite por minuto, conversa fechada (raiz oculta ou apagada),
  publicação recusada.
- Toda publicação tem a âncora `#p-<id>`, destacada quando é o alvo do link.

## Testes

Ver [README.md](README.md#testes).

## Limitações

- No modo prova (simulado) o fórum não aparece; a página da questão continua acessível fora do simulado.
- Até 2000 discussões na tela (40 páginas); respostas de até 5000 por bloco de 100 discussões.
