# 0001 — Manter Cache Components do Next 16

**Contexto.** O `create-next-app` 16.5 vem com `cacheComponents` e `partialPrefetching` ligados. Quase toda tela do
site depende do usuário logado.

**Decisão.** Manter os dois ligados.

**Por quê.** É o padrão desta versão (a documentação e os erros assumem isso), a casca das telas sai estática e
instantânea, e os `<Suspense>` que o modelo exige são justamente os estados de carregamento que a especificação pede.

**Alternativas descartadas.** Desligar `cacheComponents` (modelo antigo, mais familiar): menos atrito agora, mas
nadar contra a versão e perder a navegação instantânea.

**Consequências.** Sessão, `cookies()`, `searchParams` e `new Date()` só dentro de `<Suspense>`; `await io()` antes
de ler o relógio (já feito no `createClient()` do servidor). Ver [CLAUDE.md](../../CLAUDE.md), "Stack e armadilhas".
