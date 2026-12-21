# Interface

## O que cobre

Identidade visual, tema claro e escuro, estrutura das páginas (menu lateral no computador, barra inferior no celular)
e os componentes que toda tela usa.

| Assunto | Página |
|---|---|
| Tokens de cor, fonte, largura e tema | [theme.md](theme.md) |
| Navegação e estrutura das páginas logadas | [navigation.md](navigation.md) |
| Formulários (`Field`, senha com olho, `FormState`) | [forms.md](forms.md) |
| Avisos, estados vazio/carregando/erro | [states.md](states.md) |

## Regras gerais

- Só tokens do tema, nunca cor solta; nada do tema padrão do shadcn.
- Responsivo de verdade: 390 px e 1280 px com todas as funções; alvos de toque ≥ 40 px.
- Interface em português do Brasil; acessível por teclado.
- Componentes do shadcn (preset `radix-nova`) em `src/components/ui/`, alguns ajustados (tamanhos de botão e campo,
  padding do `Alert`). Componentes do projeto em `src/components/`.

## Testes

Prints em 390 e 1280 px, claro e escuro, deslogado e logado (skill `conferir-telas`,
[scripts/screenshots.mjs](../../../scripts/screenshots.mjs)).
