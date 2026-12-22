# Navegação

## O que faz

Estrutura comum das páginas logadas.

## Onde

- [src/app/(app)/layout.tsx](../../../src/app/%28app%29/layout.tsx): menu lateral fixo (≥ 768 px), cabeçalho e barra
  inferior no celular, link "Pular para o conteúdo", menu do usuário e **Avisos** em `<Suspense>`.
- [notification-bell.tsx](../../../src/components/app-shell/notification-bell.tsx): "Avisos" com a contagem de não
  lidos, linha logo abaixo do logo no menu lateral e sino na barra do topo do celular
  ([../notifications/bell_and_list.md](../notifications/bell_and_list.md)). Fica fora de `MAIN_NAV` (a barra inferior
  está cheia); o fallback é o mesmo link sem a contagem, componente de servidor.
- [src/components/app-shell/](../../../src/components/app-shell/): `nav-items.ts` (`MAIN_NAV`), `nav-links.tsx`
  (link ativo), `user-menu.tsx` (nome, tema, conta, sair).
- `PageHeader` ([page-header.tsx](../../../src/components/page-header.tsx)) no topo de cada página.

## Regras e detalhes

- Item novo de navegação entra em `MAIN_NAV` (Início, Radar, Materiais, Questões, Conta); a barra inferior comporta no
  máximo 5 e está cheia: a próxima seção geral precisa de uma página "Mais" também fora do concurso.
- Dentro de um concurso (`/concursos/<uuid>/…`, detectado por `examIdFromPath`) a navegação troca para `examNav(id)`:
  menu lateral com Hoje, Materiais, Questões, Chat, Preparar com IA, Cronograma, Simulados, Desempenho, Discursiva, Fórum,
  Edital e Sobre o concurso; barra inferior com Hoje,
  Materiais, Questões, Chat e **Mais** (spec §7; `examBottomNav`, os quatro primeiros de `examNav`). "Mais"
  (`/concursos/[id]/mais`) lista o que não cabe na barra (Preparar com IA, Cronograma, Simulados, Desempenho, Discursiva, Fórum, Edital, Sobre o concurso, Preferências de
  estudo, Dúvidas salvas e a navegação geral, com Início) e fica marcado nessas páginas (`isInMore`).
- Seções com várias telas usam abas no topo da página, como a área de questões (`QuestionsTabs`: Banco, Listas,
  Caderno de erros, Provas, Ranking), que rolam para o lado no celular.
- Os menus usam `usePathname()`, então ficam dentro de `<Suspense>` no layout; enquanto isso aparece a versão estática
  de [nav-static.tsx](../../../src/components/app-shell/nav-static.tsx). O fallback precisa ser componente de
  servidor: um fallback cliente quebra a validação de navegação instantânea do Next ("Could not validate `instant`").
- O cabeçalho do concurso (nome, cargo, banca, contagem até a prova) vem do layout
  `src/app/(app)/concursos/[id]/layout.tsx`.
- No computador, aproveitar a largura (lista + detalhe, painéis lado a lado), não esticar a tela do celular.
