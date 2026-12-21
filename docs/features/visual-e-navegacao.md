# Visual e navegação

## O que faz

Identidade própria ("papel e marca-texto"), tema claro e escuro, layout de computador com menu lateral e de celular
com barra inferior, estados vazio/carregando/erro.

## Tokens

Tudo em [src/app/globals.css](../../src/app/globals.css):

- Cores (oklch, claro e escuro): `background` papel quente, `foreground` tinta azul-escura, `primary` verde-petróleo,
  `highlight` âmbar (marca-texto, destaque do "Hoje" e seleção de texto), `success`, `warning`, `destructive`.
- Fontes: `--font-ui` Figtree (texto), `--font-display` Fraunces (títulos `h1–h3`), `--font-code` JetBrains Mono.
- Larguras: `max-w-reading` (42rem, texto longo) e `max-w-page` (72rem). `--sidebar-width` 15rem,
  `--bottom-nav-height` 4rem.
- Botões e campos com 40 px de altura (o preset `radix-nova` vinha com 32 px).

## Navegação

- [src/app/(app)/layout.tsx](../../src/app/%28app%29/layout.tsx): menu lateral fixo (≥ 768 px), cabeçalho e barra
  inferior no celular, link "Pular para o conteúdo".
- Itens em [src/components/app-shell/nav-items.ts](../../src/components/app-shell/nav-items.ts) (`MAIN_NAV`). A
  barra inferior comporta até 5.
- Dentro de um concurso (a partir da etapa 2) a navegação muda: barra inferior Hoje, Materiais, Questões, Chat, Mais.

## Componentes do projeto

`Logo`, `ThemeToggle`, `PageHeader`, `EmptyState`, `Notice` (avisos via `?aviso=`), e em `forms.tsx`: `Field`,
`FormMessage`, `SubmitButton`. Componentes do shadcn em `src/components/ui/`.

## Testes

Visual conferido por prints (skill `conferir-telas`, script `scripts/screenshots.mjs`) em 390 px e 1280 px, nos dois
temas.
