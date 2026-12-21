# Navegação

## O que faz

Estrutura comum das páginas logadas.

## Onde

- [src/app/(app)/layout.tsx](../../../src/app/%28app%29/layout.tsx): menu lateral fixo (≥ 768 px), cabeçalho e barra
  inferior no celular, link "Pular para o conteúdo", menu do usuário em `<Suspense>`.
- [src/components/app-shell/](../../../src/components/app-shell/): `nav-items.ts` (`MAIN_NAV`), `nav-links.tsx`
  (link ativo), `user-menu.tsx` (nome, tema, conta, sair).
- `PageHeader` ([page-header.tsx](../../../src/components/page-header.tsx)) no topo de cada página.

## Regras e detalhes

- Item novo de navegação entra em `MAIN_NAV` (Início, Materiais, Conta); a barra inferior comporta no máximo 5.
- Dentro de um concurso (`/concursos/<uuid>/…`, detectado por `examIdFromPath`) a navegação troca para `examNav(id)`:
  menu lateral com Hoje, Cronograma, Materiais, Edital e Sobre o concurso; barra inferior com Hoje, Cronograma,
  Materiais, **Mais** e Início (`examBottomNav`). "Mais" (`/concursos/[id]/mais`) lista o que não cabe na barra
  (Edital, Sobre o concurso, Preferências de estudo e a navegação geral) e fica marcado nessas páginas
  (`isInMore`). A meta da spec §7 é Hoje, Materiais, Questões, Chat e Mais: Questões (etapa 4) e Chat (etapa 5)
  tomam o lugar de Cronograma e Início na barra, e Cronograma vai para "Mais".
- Os menus usam `usePathname()`, então ficam dentro de `<Suspense>` no layout; enquanto isso aparece a versão estática
  de [nav-static.tsx](../../../src/components/app-shell/nav-static.tsx). O fallback precisa ser componente de
  servidor: um fallback cliente quebra a validação de navegação instantânea do Next ("Could not validate `instant`").
- O cabeçalho do concurso (nome, cargo, banca, contagem até a prova) vem do layout
  `src/app/(app)/concursos/[id]/layout.tsx`.
- No computador, aproveitar a largura (lista + detalhe, painéis lado a lado), não esticar a tela do celular.
