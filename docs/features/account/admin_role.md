# Papel de administrador

## O que faz

Marca contas com `role = 'admin'` para as funções de moderação e manutenção que vierem (radar, fórum, avisos).

## Onde

- `npm run admin:grant -- <e-mail>` ([scripts/grant-admin.mjs](../../../scripts/grant-admin.mjs)), com a chave
  secreta do `.env.local`.
- No banco: `public.is_admin()`, para usar em policies.

## Regras e detalhes

- Não existe tela para virar admin, e o usuário não tem grant na coluna `role`.
- Hoje só a conta do dono do projeto é admin.
