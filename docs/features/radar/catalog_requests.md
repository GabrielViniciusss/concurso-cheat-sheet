# Sugerir um concurso para o catálogo

## O que faz

Quem cadastrou um concurso na mão (privado, [decisão 0006](../../decisions/0006-concurso-manual-privado.md)) pede que
ele entre no catálogo compartilhado. Um admin confere e aprova (o concurso fica público e vai para o Radar) ou recusa
com uma nota. O admin também publica sem pedido, em `/admin/concursos`
([../exams/publish_and_duplicates.md](../exams/publish_and_duplicates.md)): o efeito é o mesmo e o pedido pendente,
se houver, é aprovado junto.

## Onde

- Pessoa: seção **Catálogo do site** em `/concursos/[id]/sobre`
  ([src/components/radar/catalog-request-section.tsx](../../../src/components/radar/catalog-request-section.tsx)),
  só para quem criou o concurso e enquanto ele é privado.
- Admin: `/radar/pedidos` ([src/app/(app)/radar/pedidos/page.tsx](../../../src/app/%28app%29/radar/pedidos/page.tsx)),
  com link no Radar.
- Actions `requestCatalog`, `withdrawCatalogRequest`, `decideCatalogRequest` em
  [src/app/(app)/radar/actions.ts](../../../src/app/%28app%29/radar/actions.ts).

## Fluxo

1. A pessoa escreve um recado opcional (até 1000 caracteres) e envia. Um pedido pendente por concurso; tentar de novo
   diz que já existe um.
2. Enquanto pendente: data do pedido e **Retirar o pedido** (apaga o pendente).
3. Recusado: a nota do admin aparece na seção e a pessoa pode pedir de novo depois de corrigir.
4. Admin, em `/radar/pedidos`: título, órgão, banca, cargos, inscrições, prova, se há edital em PDF, link oficial,
   recado e quem pediu (**nome de exibição**, nunca o e-mail). **Aprovar e publicar** ou **Recusar** (nota
   obrigatória para recusar). Embaixo, os 10 decididos mais recentes.
5. Aprovar: `publishExam` ([src/lib/exams/catalog.ts](../../../src/lib/exams/catalog.ts), o mesmo do "Publicar" de
   `/admin/concursos`): `exams.is_public = true`, pedido pendente `approved` com `decided_at` e a nota, e roda a
   sincronização só do catálogo para o concurso aparecer no Radar na hora (se as inscrições ainda estiverem abertas).
   Recusar só muda o pedido.

## Regras e detalhes

- `is_public` não tem permissão de coluna para contas logadas, nem para admin: a aprovação confere `isAdmin` na action
  e usa o cliente de serviço (`createAdminClient`) só para essa coluna. O resto (decisão no pedido) vai pelo cliente
  do admin, com o RLS.
- Depois de público, só a administração edita o concurso; quem criou continua nele, como qualquer pessoa.
- RLS: o pedido só é criado por quem criou um concurso privado; lê quem pediu ou admin; só admin decide; quem pediu
  apaga enquanto pendente (`tests/integration/rls-radar.test.ts`).

## Arquivos

`src/app/(app)/radar/actions.ts`, `src/lib/exams/catalog.ts`, `src/app/(app)/radar/pedidos/page.tsx`,
`src/components/radar/catalog-request-section.tsx`, `catalog-request.tsx`, `decide-form.tsx`,
`src/app/(app)/concursos/[id]/sobre/page.tsx`.

## Limitações

- Sem aviso por e-mail quando o pedido é decidido; no site, o gatilho `exam_publication_requests_notify` manda o aviso
  `catalog_decision` ([../notifications/README.md](../notifications/README.md)).
