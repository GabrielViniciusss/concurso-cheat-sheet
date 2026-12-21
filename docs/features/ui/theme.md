# Tema e tokens

## O que faz

Paleta "papel e marca-texto" nos temas claro e escuro, com troca pelo `ThemeToggle` (next-themes, segue o sistema
por padrão).

## Onde

Tudo em [src/app/globals.css](../../../src/app/globals.css); fontes em [src/app/layout.tsx](../../../src/app/layout.tsx).

## Tokens

- Cores (oklch, claro e escuro): `background` papel quente, `foreground` tinta azul-escura, `primary` verde-petróleo,
  `highlight` âmbar (marca-texto, destaque do "Hoje" e seleção de texto), `success`, `warning`, `destructive`,
  `muted`, `card`, `border`.
- Fontes: `--font-ui` Figtree (texto), `--font-display` Fraunces (títulos `h1–h3`), `--font-code` JetBrains Mono.
- Larguras: `max-w-reading` (42rem, texto longo) e `max-w-page` (72rem). `--sidebar-width` 15rem,
  `--bottom-nav-height` 4rem.
- Botões e campos com 40 px de altura (o preset vinha com 32 px).

## Regras e detalhes

Cor nova entra como token nos dois temas e com contraste conferido nos prints; nunca como classe literal
(`text-blue-600`) num componente.
