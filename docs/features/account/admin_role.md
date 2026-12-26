# Papel de administrador

## O que faz

Marca contas com `role = 'admin'` para as funções de moderação e manutenção que vierem (radar, fórum, avisos).

## Onde

- `npm run admin:grant -- <e-mail>` ([scripts/grant-admin.mjs](../../../scripts/grant-admin.mjs)), com a chave
  secreta do `.env.local`.
- No banco: `public.is_admin()`, para usar em policies.
- Telas do admin (404 para os demais), com links na seção "Administração" de `/conta`: `/admin/moderacao` (fórum e
  questões reportadas, [../forum/moderation.md](../forum/moderation.md)), `/radar/pedidos` (pedidos para o catálogo,
  [../radar/catalog_requests.md](../radar/catalog_requests.md)) e `/admin/concursos` (concursos privados, duplicados,
  publicar e avisar, [../exams/publish_and_duplicates.md](../exams/publish_and_duplicates.md)).

## Regras e detalhes

- Não existe tela para virar admin, e o usuário não tem grant na coluna `role`.
- Hoje só a conta do dono do projeto é admin.
