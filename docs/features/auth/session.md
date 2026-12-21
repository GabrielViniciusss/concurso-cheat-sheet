# Sessão, proteção de rotas e sair

## O que faz

Decide quem pode abrir cada página e mantém a sessão renovada.

## Onde

- [src/proxy.ts](../../../src/proxy.ts) → `updateSession` em [src/lib/supabase/proxy.ts](../../../src/lib/supabase/proxy.ts).
- [src/lib/auth/routes.ts](../../../src/lib/auth/routes.ts): `PUBLIC_PATHS`, `PUBLIC_PREFIXES` (`/auth/`),
  `GUEST_ONLY_PATHS`, `safeNextPath()`.
- [src/lib/auth/session.ts](../../../src/lib/auth/session.ts): `getCurrentUser()` e `requireUser()`.
- Sair: action `signOut` em [src/lib/auth/actions.ts](../../../src/lib/auth/actions.ts), no menu do usuário
  ([user-menu.tsx](../../../src/components/app-shell/user-menu.tsx)).

## Fluxo

1. Em toda requisição (menos arquivos estáticos), o proxy chama `getClaims()`, que renova o token se preciso, e
   copia cookies e cabeçalhos de cache para a resposta (também nos redirecionamentos).
2. Deslogado em rota privada → `/entrar?next=<caminho>`. Logado em `/`, `/entrar` ou `/cadastrar` → `/inicio`.
3. A página e a action conferem de novo: `getCurrentUser()` (cacheado por requisição com `cache` do React: claims +
   linha de `profiles`) ou `requireUser()`, que redireciona para `/entrar` sem sessão.
4. Sair: `signOut()` apaga a sessão e vai para `/`.

## Regras e detalhes

- O proxy é só **otimista**; a autorização de verdade é `requireUser()` + RLS. Toda Server Action chama
  `requireUser()` de novo.
- `getClaims()` valida a assinatura do token; nunca confie só no cookie.
- Ler a sessão fora de `<Suspense>` quebra o build (Cache Components,
  [../../decisions/0001-cache-components.md](../../decisions/0001-cache-components.md)).
- Rota nova é privada por padrão; tornar pública exige mudar `routes.ts` (e o teste).

## Testes

`src/lib/auth/routes.test.ts`. Em produção: `/inicio` deslogado → 307 para `/entrar?next=%2Finicio`.
