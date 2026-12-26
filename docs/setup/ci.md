# CI (GitHub Actions)

O trabalho vai direto para a `main`, que a Vercel publica sozinha. O CI é a rede que pega o que escapou da
conferência local: roda a cada push (qualquer branch) e a cada pull request.

## O que roda

[.github/workflows/ci.yml](../../.github/workflows/ci.yml), Node 24, num clone limpo:

1. `npm ci`
2. `npm run typecheck` (`next typegen && tsc --noEmit`: os tipos `PageProps`/`LayoutProps` só existem depois do
   `next typegen`, então um clone novo sem ele falhava com "Cannot find name 'PageProps'")
3. `npm run lint`
4. `npm test` (unitários)

## O que fica de fora, de propósito

- **Testes de integração** (`npm run test:integration`): usam o Supabase hospedado com a chave secreta. Não entram
  segredos no CI, e esses testes criam e apagam contas no banco de produção; continuam rodando na máquina.
- **`npm run build`**: a Vercel já faz o build de cada push da `main` e marca o commit (status "Vercel").
- **Smoke no navegador** (`scripts/smoke.mjs`): local, contra `next start` (skill `fechar-etapa`).
- **Testes que precisam de arquivos fora do git** (`real-pdfs.test.ts`): pulam sozinhos sem `.fixtures/`.

## Como conferir

- Depois do push: `gh run list --limit 3` ou `gh run watch`; o commit também mostra o selo no GitHub.
- O CI não bloqueia a publicação (a Vercel publica a `main` de qualquer jeito). Falhou: corrija no próximo commit.
