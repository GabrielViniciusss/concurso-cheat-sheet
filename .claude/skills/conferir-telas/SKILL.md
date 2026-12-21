---
name: conferir-telas
description: Tira prints das telas deste projeto em largura de celular (390 px) e de computador (1280 px), nos temas claro e escuro, deslogado e logado com uma conta temporária, e confere o resultado. Use depois de mexer em qualquer tela e antes de dizer que uma etapa está pronta.
---

# Conferir telas

## 1. Servidor

Se não houver um rodando na porta 3100, suba em segundo plano e guarde o log:

```bash
npm run dev > <scratchpad>/dev.log 2>&1 &   # http://localhost:3100
```

A porta 3000 costuma ser de outro projeto da máquina: não mate processos que você não iniciou.

## 2. Prints

```bash
node scripts/screenshots.mjs --dark \
  --public /,/entrar \
  --private /inicio,/conta,/rota-nova \
  --out .screenshots
```

Para conferir produção, troque a base: `--base https://concursos-cheatsheet.vercel.app`.

O script cria uma conta `@example.com` confirmada, entra pelo formulário de verdade, fotografa cada rota nas duas
larguras e nos dois temas, e apaga a conta no fim. `.screenshots/` está no `.gitignore`.

## 3. O que olhar (abra os PNG com Read)

- Celular: nada cortado ou com rolagem horizontal (tabela pode rolar dentro do próprio bloco), alvos de toque
  grandes, barra inferior não cobre o fim do conteúdo. A barra aparecer no meio do print de página inteira é
  efeito do print, não defeito; o mesmo vale para o menu lateral (fixo, altura da tela) parecer cortado no fim de uma
  página longa no computador.
- Computador: usa a largura, menu lateral visível, nada esticado demais para leitura.
- Escuro: contraste do texto secundário e dos botões desabilitados.
- Estados vazios e de carregamento com texto útil.

## 4. Avisos do Next

O selo "N Issue" no canto do print é o overlay de desenvolvimento. Procure a causa no log:

```bash
grep -n "Error\|unstable value\|Warning" <scratchpad>/dev.log | tail
```

Causas comuns nesta versão: leitura de sessão fora de `<Suspense>`, e `Date.now()`/`new Date()` antes de
`await io()`. Só considere resolvido se a requisição nova não gerar o aviso de novo (compare os números de linha do
log antes e depois).
