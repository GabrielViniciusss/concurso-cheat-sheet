# Radar de concursos

## O que cobre

A lista de concursos com inscrições abertas (spec §4.2, etapa 7): filtros, prazo, "vou fazer esse", as fontes que o
alimentam e a sincronização diária. Também o caminho pelo qual um concurso cadastrado por alguém entra no catálogo
compartilhado (e daí no Radar), e a busca na web sob demanda.

| Fluxo | Página |
|---|---|
| Sincronização diária das fontes (catálogo, Diário Oficial, PCI) | [sync.md](sync.md) |
| Tela do Radar: filtros, cartões, "vou fazer esse" | [radar_page.md](radar_page.md) |
| Sugerir um concurso para o catálogo; pedidos do admin | [catalog_requests.md](catalog_requests.md) |
| Procurar na web (IA, só para quem pediu, nada guardado) | [web_search.md](web_search.md) |
| Filtros salvos e aviso de concurso novo (etapa 8) | [../notifications/saved_filters.md](../notifications/saved_filters.md) |

## Rotas

| Rota | O que é |
|---|---|
| `/radar` | lista com filtros (`?busca`, `uf`, `regiao`, `cargo`, `escolaridade`, `salario`, `inscricoes=todas`, `pagina`), filtros salvos, fontes e "Procurar na web" |
| `/radar/entrar/[examId]` | "vou fazer esse" num concurso do catálogo: escolher o cargo e criar o meu concurso |
| `/radar/pedidos` | só admin: pedidos para o catálogo (404 para os demais) |
| `/admin/concursos` | só admin: publicar sem pedido e avisar cópias privadas de um concurso do catálogo ([../exams/publish_and_duplicates.md](../exams/publish_and_duplicates.md)) |
| `/concursos/novo?radar=<id do item>` | "vou fazer esse" num item que não está no catálogo: cadastro na mão pré-preenchido |
| `/api/cron/radar` | sincronização diária (Vercel Cron, `CRON_SECRET`) |

## Dados

Migration `supabase/migrations/20261226100000_radar_and_catalog_requests.sql`.

- `radar_sources`: uma linha por fonte (`catalog`, `dou`, `pci`) com rótulo, link e o estado da última sincronização
  (`last_run_at`, `last_ok_at`, `last_error` até 2000 caracteres, `item_count`). Quem tem login lê; só o servidor
  escreve.
- `radar_items`: o que o Radar lista, único por `(source, external_id)`. Campos: título, órgão, banca, cargos (`text[]`),
  vagas e salário em texto, `salary_max` (R$, para o filtro), escolaridade (`fundamental|medio|superior`), UF, região,
  área, `opens_at`/`closes_at` (inscrições), `page_url`, `edital_url`, `published_on`, `summary`, `exam_id` (quando
  vem do catálogo) e `hidden`. Migration `20261229110100_radar_deadline_updates.sql`: `deadline_changes` (mudanças de
  prazo lidas de atos posteriores do Diário Oficial, formato em `src/lib/radar/deadline.ts`), `deadline_in_annex`
  (o edital manda o prazo a um anexo que o texto não traz) e `registration_url` (site das inscrições citado no edital)
  ([decisão 0018](../../decisions/0018-radar-prazo-atualizado-pelo-diario-oficial.md)). Só o servidor (`service_role`) insere e atualiza; quem tem login lê os não escondidos;
  admin pode mudar `hidden` (ainda sem tela).
- `radar_saved_filters` (migration da etapa 8, `20261227100000_forum_sharing_notifications.sql`): filtros salvos de cada
  pessoa, com nome e o sino de aviso ([../notifications/saved_filters.md](../notifications/saved_filters.md)).
  `first_seen_at` de `radar_items` é o que a rotina de avisos usa para saber o que é novo.
- `exam_publication_requests`: pedido de quem criou um concurso **privado** para ele entrar no catálogo
  ([catalog_requests.md](catalog_requests.md)). Um pendente por concurso (índice único parcial).

## Regras gerais

- **As telas leem do banco, nunca da fonte** (spec §4.2). As fontes ficam atrás da interface `RadarSource`
  (`src/lib/radar/source.ts`) e só rodam no servidor.
- **Sem IA na sincronização:** o cron não tem usuário para descontar cota; a extração do Diário Oficial é por código.
- **PCI desligada** até a autorização por escrito ([decisão 0011](../../decisions/0011-radar-pci-depende-de-autorizacao.md)).
- O Radar mostra só as fontes ligadas no ambiente, cada uma com link e "atualizado em …"; o último erro aparece só para
  admin.
- Datas sem hora são dias de Brasília na sincronização; o "faltam N dias" usa o fuso da pessoa.

## Arquivos principais

- [src/lib/radar/](../../../src/lib/radar/): `text.ts` (UF → região, dinheiro, escolaridade, datas, período de
  inscrição, "concurso público", cargos, vagas, banca, HTML → texto), `item.ts` (validação e corte nos limites do
  banco), `dou-xml.ts` (XML do INlabs), `catalog-map.ts`, `pci-map.ts`, `filter.ts` (filtros e rótulos),
  `source.ts`, `sources/` (catálogo, DOU, PCI), `sync.ts` (`syncRadar`), `queries.ts`. `filter.ts` também tem
  `radarFilterClauses` (a parte do filtro que roda no banco, usada pela tela e pelos avisos) e as funções do filtro
  salvo (`radarFilterToStored`, `radarFilterFromStored`, `describeRadarFilter`).
- [src/app/(app)/radar/](../../../src/app/%28app%29/radar/): página, `actions.ts`, `entrar/[examId]`, `pedidos`.
- [src/components/radar/](../../../src/components/radar/): cartão, busca na web, formulários, filtros salvos.
- [src/app/api/cron/radar/route.ts](../../../src/app/api/cron/radar/route.ts).

## Testes

- Unitários: `src/lib/radar/text.test.ts`, `item.test.ts`, `dou-xml.test.ts` (fixture escrita à mão em
  `src/lib/radar/__fixtures__/`, mais um ZIP montado no teste), `maps.test.ts` (PCI com objeto de exemplo, catálogo),
  `filter.test.ts`, `deadline.test.ts` (atos de mudança de prazo e prazo no anexo, textos escritos para o teste).
- Integração: `tests/integration/radar-sync.test.ts` (sincroniza só o catálogo contra o banco real: concurso público
  aparece, `hidden` sobrevive, sai do Radar quando sai do catálogo; restaura o contador da fonte) e
  `tests/integration/rls-radar.test.ts` (permissões).

## Limitações

- **Diário Oficial:** login, download e leitura conferidos contra o INlabs em 2026-12-22, e a extração calibrada em
  três dias reais (precisão e revocação 7/7, [sync.md](sync.md#medição-nos-arquivos-reais-17-18-e-21122026-seção-3));
  ainda é regex: prazo, vagas e cargos em tabela às vezes faltam. Prorrogação, reabertura e retificação de inscrições
  mudam o prazo do item já listado (mesmo órgão e número de edital), mas a regra ainda não viu um ato real.
- **PCI** nunca chamada (termos de uso); só o mapeamento é testado.
- **Busca na web** não testada ao vivo: o plano gratuito do Gemini não tem busca (429).
- Sem tela para o admin esconder um item (a permissão existe).
