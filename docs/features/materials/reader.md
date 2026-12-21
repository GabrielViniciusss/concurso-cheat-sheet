# Leitor

## O que faz

Mostra o material: Markdown com índice numerado, tabelas que rolam na horizontal, blocos de código e fórmulas
(KaTeX); PDF embutido no computador e "Abrir PDF"/"Baixar" (link assinado de 1 hora); link com observação.

## Onde

`/materiais/[id]` ([page.tsx](../../../src/app/%28app%29/materiais/%5Bid%5D/page.tsx)), `MarkdownView`
(react-markdown + remark-gfm + remark-math + rehype-katex), estilos `.md` em
[globals.css](../../../src/app/globals.css).

## Seções numeradas

[src/lib/materials/sections.ts](../../../src/lib/materials/sections.ts) é a única fonte da numeração, usada pelo
leitor, pelo índice, pela tela de ligações e pelo cronograma:

- Um único `#` no início seguido de títulos menores é o título do documento (id `titulo`), sem número.
- Os títulos do nível de cima viram seções 1, 2, 3…; os de baixo, 1.1, 1.2… Id `s-1`, `s-1-2`.
- A numeração vem da árvore do Markdown (ignora `#` dentro de blocos de código; aceita título sublinhado com `---`).
- Listas de seções: `parseSectionList("1, 3-5")` → `[1, 3, 4, 5]`; `formatSectionList` → "1, 3 a 5".

## Leitura aberta pelo cronograma

`/materiais/[id]?leitura=<id da leitura>` (os botões de leitura dos blocos no "Hoje"): no topo, o aviso
"Para esta sessão: seções 1, 3 a 5 (cerca de 40% do arquivo)", um link para cada seção, a observação do bloco e o
caminho de volta para o dia. No texto, cada seção do nível de cima fica num `<section data-section="n">`
(`remarkFocusSections`) e as do dia ganham `md-focus` (fundo de marca-texto). A porcentagem é a fatia de caracteres
das seções escolhidas (`sectionShare`). Leitura de outra pessoa ou de outro material é ignorada.

## Limitações

- No celular o PDF não é embutido (navegadores móveis não mostram bem); abre no leitor do aparelho.
- Em PDF e link não há como numerar seções: o aviso da sessão mostra as seções e a observação, sem porcentagem nem
  destaque.
