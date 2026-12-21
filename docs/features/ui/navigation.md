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

- Item novo de navegação entra em `MAIN_NAV`; a barra inferior comporta no máximo 5.
- Dentro de um concurso (a partir da etapa 2) a navegação muda: barra inferior Hoje, Materiais, Questões, Chat, Mais
  (spec §7).
- No computador, aproveitar a largura (lista + detalhe, painéis lado a lado), não esticar a tela do celular.
