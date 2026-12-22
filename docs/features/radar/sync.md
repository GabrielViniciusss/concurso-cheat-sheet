# Sincronização das fontes

## O que faz

Uma vez por dia, o servidor consulta cada fonte ligada, valida o que veio e grava em `radar_items`; registra em
`radar_sources` quando rodou, se deu certo, o erro e quantos itens a fonte tem.

## Onde

- `syncRadar(admin, now, sources?)` em [src/lib/radar/sync.ts](../../../src/lib/radar/sync.ts).
- Rota [src/app/api/cron/radar/route.ts](../../../src/app/api/cron/radar/route.ts), `maxDuration = 300`, chamada pelo
  Vercel Cron (`vercel.json`, `0 14 * * *`: no plano Hobby dispara em algum momento entre 14:00 e 14:59 UTC, 11h em
  Brasília, depois de os arquivos do DOU saírem às 10h). Também roda só com o catálogo quando um admin aprova um
  pedido ([catalog_requests.md](catalog_requests.md)).

## Fluxo

1. Para cada fonte com `enabled()` verdadeiro, em sequência: `fetch(now, admin)` devolve `RadarItemInput[]`.
2. `toRows` valida com zod e corta nos limites do banco (título 300, banca 120, textos 500, resumo 4000, até 200
   cargos, link só `http(s)`, UF de 2 letras, região e escolaridade da lista, datas válidas, `opens_at` depois do fim
   vira nulo). Item sem título ou sem id é descartado e contado.
3. Upsert em lotes de 500 com `onConflict: source,external_id`. `hidden` e `first_seen_at` não vão nas linhas: a
   escolha do admin e a primeira aparição sobrevivem.
4. Limpeza:
   - fonte **completa** (`complete: true`, o catálogo): itens que não vieram são apagados;
   - fonte **incremental** (DOU, PCI): some 30 dias depois do fim das inscrições, ou 120 dias depois da publicação
     quando o edital não trouxe a data.
5. `radar_sources`: `last_run_at`, `last_ok_at`, `last_error = null`, `item_count`. Se a fonte falhar, grava só
   `last_run_at` e `last_error` (até 2000 caracteres) e **segue para a próxima**. A rota responde 500 se alguma falhou.

## Fontes

### Catálogo do site (`catalog`, sempre ligada)

Concursos `exams.is_public` com `registration_end` hoje ou depois, ou sem essa data mas com a prova no futuro (dia de
Brasília). `external_id` e `exam_id` = id do concurso; banca; cargos de `exam_roles` (vagas e salário por cargo,
`salary_max` = maior salário); UF tirada do título ou do órgão ("…/PE", "de Pernambuco"); `page_url` = link oficial.
O edital em PDF fica no bucket privado: o Radar gera um link temporário na hora de mostrar.

### Diário Oficial da União (`dou`)

Ligada quando existem `INLABS_EMAIL` e `INLABS_PASSWORD` ([../../setup/inlabs.md](../../setup/inlabs.md)).

- **Acesso** (exemplo oficial, `Imprensa-Nacional/inlabs`, `public/python/inlabs-auto-download-xml.py`): `POST
  https://inlabs.in.gov.br/logar.php` com `email` e `password` (formulário) → cookie `inlabs_session_cookie` → `GET
  https://inlabs.in.gov.br/index.php?p=<AAAA-MM-DD>&dl=<AAAA-MM-DD>-<SEÇÃO>.zip` com esse cookie e o cabeçalho
  `origem: 736372697074`. 404 = edição não publicada. Os arquivos saem às 10h; o INlabs guarda 4 meses.
- **Seções lidas:** `DO3` e `DO3E` do dia (Brasília). Editais de abertura saem na seção 3; as seções 1 e 2 trazem
  autorizações, nomeações e resultados. Resposta que não é ZIP conta como "não publicado" (com aviso no log).
- **ZIP** aberto com `fflate` (`unzipSync`), só os `.xml` de até 200 KB; arquivos sem "concurso" no texto nem são
  analisados.
- **Formato do XML** (um ato por arquivo, UTF-8 com BOM; raiz `<xml><article …><body>`; atributos `idMateria`,
  `pubName`, `artType`, `pubDate` em dd/mm/aaaa, `artCategory` com a hierarquia do órgão separada por "/", `pdfPage`;
  no `body`, `Identifica`, `Data`, `Ementa`, `Titulo`, `SubTitulo` e `Texto` com HTML dentro de CDATA). Fontes:
  - "Dicionário de Dados do XML" da Imprensa Nacional (pedido de LAI NUP 00137.009396/2023-18), reproduzido no TCC
    de B. Calderon (UFSC, 2023), pp. 25-26 e 34-36;
  - `gestaogovbr/Ro-dou` @ `29d9b2e`: `dag_load_inlabs/ro_dou_inlabs_load_pg_dag.py` L199-208 e
    `src/hooks/inlabs_hook.py` L29 (anexos `ANEXO`/`QUADRO`/`TABELA`) e L544-551 (`pdfPage` como link);
  - XMLs reais publicados no GitHub (`argalvao/DOU_NOTIFICATION` @ `fbc948f`, `zebook-ia/agrfoi` @ `a2a534a`);
  - tipos de ato dos concursos: `HugoCBB/bot-concurso` @ `ed177bc`, `app/modules/sources/dou.py` L49-106.
- **O que vira item:** o ato que é edital de abertura de concurso público. Fica de fora: anexos, "Edital de
  notificação/intimação/citação/leilão/credenciamento/chamamento", "Resultado…", e cabeçalhos com resultado,
  homologação, convocação, retificação, classificação, nomeação, gabarito, prorrogação, suspensão, cancelamento,
  extrato. Precisa citar "concurso público" e "inscrições" (`isConcursoOpening`).
- **Extração por regex** (nulo quando não acha): período de inscrição, cargos, vagas, salário (só valores perto de
  "remuneração", "vencimento", "subsídio"…, nunca a taxa de inscrição), escolaridade, banca (lista das mais comuns),
  UF (do órgão e do começo do texto; sem UF, região `nacional`). Órgão = a instituição mais específica do
  `artCategory`. Título = "órgão: identifica". Link = `pdfPage` (o XML não traz o endereço amigável do in.gov.br).

### PCI Concursos (`pci`)

Ligada só com `PCI_AUTHORIZED=on`, depois da autorização por escrito ([decisão 0011](../../decisions/0011-radar-pci-depende-de-autorizacao.md)).
`listPciConcursos()` → `pciItem` ([src/lib/radar/pci-map.ts](../../../src/lib/radar/pci-map.ts)): cargos, vagas e
salário (o maior "R$"), formação, UF, região, datas (formato nunca visto ao vivo: lidas por um parser tolerante a
dd/mm/aaaa, ISO e "5 de janeiro de 2027", com o texto das datas como reserva), link da notícia.

## Rodar na mão

- Produção: Vercel → projeto → Settings → Cron Jobs → `/api/cron/radar` → "Run".
- Local, com o servidor rodando na 3100 e um `CRON_SECRET` no `.env.local` (não vem por padrão; gere um só para a
  máquina), sem exibir o segredo:

  ```bash
  set -a; . ./.env.local; set +a
  curl -s -H "Authorization: Bearer $CRON_SECRET" http://localhost:3100/api/cron/radar
  ```

  A resposta lista, por fonte, `saved`, `dropped`, `removed`, `total` e `error`. Atenção: o banco local é o de
  produção ([../../decisions/0005-banco-hospedado-sem-supabase-local.md](../../decisions/0005-banco-hospedado-sem-supabase-local.md)).

## Arquivos

`src/lib/radar/sync.ts`, `source.ts`, `item.ts`, `text.ts`, `dou-xml.ts`, `catalog-map.ts`, `pci-map.ts`,
`sources/catalog.ts`, `sources/dou.ts`, `sources/pci.ts`; `src/app/api/cron/radar/route.ts`; `vercel.json`.

## Testes

Unitários de cada parser e da validação; `tests/integration/radar-sync.test.ts` com o catálogo no banco real.

## Limitações

- DOU: login, cookie e resposta para arquivo inexistente seguem o exemplo oficial, mas não foram testados (sem conta).
  O parser foi testado com um XML escrito à mão no formato documentado, não com um edital real de abertura.
- Um dia que o cron não rodar não é lido depois (o DOU é lido dia a dia).
- A extração por regex erra: campos que não acha ficam vazios, e o cartão manda conferir no Diário Oficial.
