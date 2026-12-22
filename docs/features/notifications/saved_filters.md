# Filtros salvos do Radar

## O que faz

Guarda os filtros do Radar com um nome, para voltar a eles num toque e, com o sino ligado, receber um aviso por dia
quando aparece concurso novo que combina.

## Onde

Painel lateral de `/radar` (abaixo dos filtros; no celular, abaixo do painel de filtros recolhido): seção **Filtros
salvos** ([src/components/radar/saved-filters.tsx](../../../src/components/radar/saved-filters.tsx)) e o formulário
**Salvar este filtro** ([save-filter-form.tsx](../../../src/components/radar/save-filter-form.tsx)). Actions em
[src/app/(app)/radar/actions.ts](../../../src/app/%28app%29/radar/actions.ts) (`saveRadarFilter`,
`setRadarFilterNotify`, `deleteRadarFilter`); leitura em `listSavedRadarFilters` de `src/lib/radar/queries.ts`.

## Fluxo

1. Com algum filtro ativo (e ainda não salvo igual), aparece **Salvar este filtro** (recolhido): nome sugerido a partir
   do filtro (`describeRadarFilter`, ex.: "“ti” · Nordeste · Superior") e a caixa **Me avisar quando aparecer concurso
   novo com este filtro** (marcada). Salvar → mensagem de sucesso no lugar do formulário.
2. A lista mostra cada filtro salvo: o nome é um link que aplica o filtro (marcado quando é o que está na tela), o sino
   liga/desliga o aviso (`aria-pressed`) e a lixeira apaga, com confirmação.
3. Sem filtro ativo e sem nada salvo, só uma linha explicando que dá para salvar.
4. Os avisos saem na rotina diária ([daily_cron.md](daily_cron.md)).

## Regras e detalhes

- O filtro é guardado como os **parâmetros de busca do Radar** (`{ "busca": "ti", "regiao": "nordeste" }`), já
  normalizados por `parseRadarFilter` → `radarFilterToStored`; ao ler, `radarFilterFromStored` descarta chave
  desconhecida ou valor que não seja texto e passa de novo por `parseRadarFilter`. A página (`pagina`) não entra.
- O formulário manda os parâmetros num campo escondido; o servidor revalida tudo e recusa um filtro vazio.
- No máximo 20 filtros por pessoa (conferido na action). Nome de 1 a 80 caracteres.
- O sino de cada filtro é a única preferência de aviso que existe.

## Arquivos

`src/app/(app)/radar/page.tsx` (`SavedFiltersSection`), `actions.ts`, `src/components/radar/saved-filters.tsx`,
`save-filter-form.tsx`, `src/lib/radar/filter.ts`, `queries.ts`.

## Testes

`src/lib/radar/filter.test.ts` (ida e volta, chaves desconhecidas, nome sugerido); permissões da tabela em
`tests/integration/rls-forum-sharing.test.ts`; o aviso em `tests/integration/notifications-cron.test.ts`.
