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
3. Upsert em lotes de 500 com `onConflict: source,external_id`. `hidden`, `first_seen_at` e `deadline_changes` não
   vão nas linhas: a escolha do admin, a primeira aparição e as mudanças de prazo sobrevivem.
   Depois, se a fonte trouxe **atos de mudança de prazo** (só o DOU), `applyDeadlineUpdates` os aplica nos itens já
   listados (veja "Mudança de prazo" abaixo).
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
  `origem: 736372697074`. 404 = edição não publicada. Os arquivos saem às 10h; o INlabs guarda 4 meses. Login,
  download e descompactação conferidos contra o serviço real em 2026-12-22.
- **Seções lidas:** `DO3` e `DO3E` do dia (Brasília). Editais de abertura saem na seção 3; as seções 1 e 2 trazem
  autorizações, nomeações e resultados. Resposta que não é ZIP conta como "não publicado" (com aviso no log).
- **ZIP** aberto com `fflate` (`unzipSync`), só os `.xml` de até 200 KB. Tamanho real da seção 3: 3,5 a 7 MB, 2,4 a
  3,2 mil XMLs, nenhum acima de 200 KB; ler e analisar um dia leva menos de 0,5 s.
- **Formato do XML** (um ato por arquivo, UTF-8 com BOM; raiz `<xml><article …><body>`; atributos `idMateria`,
  `pubName`, `artType`, `pubDate` em dd/mm/aaaa, `artCategory` com a hierarquia do órgão separada por "/", `pdfPage`;
  no `body`, `Identifica`, `Data`, `Ementa`, `Titulo`, `SubTitulo` e `Texto` com HTML dentro de CDATA). **Ato longo
  vem partido** em vários arquivos (`…_24776346-1.xml`, `-2`, …) com o mesmo `idMateria`; só a primeira parte tem o
  `Identifica`, e o cronograma costuma estar na última. `mergeDouParts` junta as partes na ordem do `id` antes de ler.
  Fontes:
  - "Dicionário de Dados do XML" da Imprensa Nacional (pedido de LAI NUP 00137.009396/2023-18), reproduzido no TCC
    de B. Calderon (UFSC, 2023), pp. 25-26 e 34-36;
  - `gestaogovbr/Ro-dou` @ `29d9b2e`: `dag_load_inlabs/ro_dou_inlabs_load_pg_dag.py` L199-208 e
    `src/hooks/inlabs_hook.py` L29 (anexos `ANEXO`/`QUADRO`/`TABELA`) e L544-551 (`pdfPage` como link);
  - XMLs reais publicados no GitHub (`argalvao/DOU_NOTIFICATION` @ `fbc948f`, `zebook-ia/agrfoi` @ `a2a534a`);
  - tipos de ato dos concursos: `HugoCBB/bot-concurso` @ `ed177bc`, `app/modules/sources/dou.py` L49-106;
  - os ZIPs reais da seção 3 de 17, 18 e 21/12/2026 (medição abaixo).
- **O que vira item** (`notOpeningReason`/`isConcursoOpening` em `text.ts`, `douItemFromArticle` em `dou-xml.ts`):
  o edital que **abre** um concurso para cargo efetivo (inclui professor efetivo do magistério superior/EBTT, o
  "concurso de admissão" militar e o "processo seletivo público" de estatal). O "cabeçalho" do ato é o `artType`, o
  `Identifica` e as linhas antes do preâmbulo ("O Reitor…, no uso de suas atribuições"). Fica de fora:
  - tipos de ato que nunca abrem concurso: anexos, "Edital de notificação/intimação/…", "Resultado…",
    "Retificação…", "Aviso de prorrogação/anulação/licitação…", "Extrato…", "Edital de convocação";
  - cabeçalho com resultado, homologação, convocação, retificação, classificação, nomeação, prorrogação, anulação,
    inclusão *sub judice*, chamada/aproveitamento, validade, etapa…;
  - o que o preâmbulo diz que o ato faz, logo depois de "torna público" ou "resolve" ("torna pública a prorrogação…",
    "resolve: I - RETIFICAR o resultado…"): o tipo "Edital" esconde muitas retificações e convocações;
  - **temporários** (decisão desta calibração): "processo seletivo simplificado", professor substituto/visitante,
    contratação por tempo determinado, Lei 8.745/1993. São a maioria dos "processos seletivos" da seção 3 (dezenas por
    dia) e a spec pede concursos; um cargo temporário com edital de concurso público ainda entra;
  - seleção que não é emprego: pós-graduação, cursos de graduação/SiSU, residência, estágio, bolsas, consultoria,
    cursos de formação de aquaviários (no cabeçalho; no preâmbulo só "seleção para o curso/programa de…", porque
    "Doutorado em…" e "Residência Médica em…" também são requisitos de professor);
  - ato sem sinal de abertura no começo ("abertura", "inscrições", "será realizado concurso"…), como a distribuição
    de vagas do CPNU entre aprovados;
  - cabeçalho que cita só um ano antigo (≤ ano da publicação − 2: "AUDITOR-FISCAL … - 2014"), que fala de um concurso
    velho.
  Precisa ainda citar "inscrição/inscrições" em algum ponto.
- **Mudança de prazo** (`douDeadlineUpdate` em `dou-xml.ts`, `registrationChange`/`editalRefs` em `text.ts`,
  casamento e aplicação em [deadline.ts](../../../src/lib/radar/deadline.ts); [decisão 0018](../../decisions/0018-radar-prazo-atualizado-pelo-diario-oficial.md)):
  ato cujo tipo, identifica ou começo fala de **prorrogação**, **reabertura** ou **retificação**, cita inscrição e
  concurso e traz uma nova data final (não anterior ao ato). Retificação: o período do "leia-se", lido como num edital
  de abertura. Outros: a primeira frase que move as inscrições ("ficam prorrogadas as inscrições… até 20 de fevereiro
  de 2027", "o período de inscrição passa a ser de 05/01/2027 a 25/01/2027"); frase sobre isenção, taxa, pagamento,
  recurso ou prova não conta. O ato vai para o item do **mesmo órgão** cujo título tem **um número de edital que o ato
  cita** ("206/2026"; "Edital nº 1, de 17 de dezembro de 2026" = "1/2026"; o número do próprio ato não conta),
  publicado antes dele, **só se houver um**. O item ganha o novo `closes_at` (e `opens_at`, se o ato deu o período
  inteiro), perde a marca de prazo no anexo e guarda a mudança em `deadline_changes` (ato, tipo, data, antes, depois,
  link; até 20). O mesmo ato não se aplica de novo. Concurso do site nunca muda por aqui.
- **Prazo no anexo e site das inscrições:** sem período lido, texto que manda as inscrições ao "cronograma (Anexo I)"
  marca `deadline_in_annex` (o anexo não vem no XML: UFR 19 de 21/12/2026). `registration_url` = primeiro endereço
  numa frase sobre inscrição que não fala de taxa, pagamento, GRU ou isenção (nos três dias: 7 de 7 itens com site; o
  da UFMG é a página de publicações onde ficam os formulários).
- **Editais complementares:** universidades publicam no mesmo dia um edital principal e um "complementar ao Edital nº
  X" por área (UFU: 1 + 15). `douItemsFromArticles` junta os complementares no item do principal (inscrições da
  menor abertura à maior data final, cargos, vagas somadas, maior salário, UF) e soma "+N editais complementares" ao
  resumo; sem o principal no lote, o primeiro complementar vira o item.
- **Extração por regex** (nulo ou vazio quando não acha; uma lista vazia é melhor que lixo):
  - **inscrições** (`registrationPeriod`): o primeiro intervalo de datas cujo rótulo fala de inscrição — a frase antes
    da data, ou a linha de cima numa tabela de cronograma ("Período de inscrições | 21/12/2026 a 04/02/2027") — e não
    de isenção, taxa, pagamento, recurso, resultado, "novo período" (reabertura se ficar deserto)… Formas lidas: "no
    dia 21 de dezembro de 2026 até o dia 04 de fevereiro de 2027", "no período de 25/01/2027 a 24/02/2027, estarão
    abertas as inscrições", "iniciando-se às 08 horas do dia 14/01/2027 e encerrando-se às 16 horas do dia
    28/01/2027", "de 5 a 30 de janeiro", "até 04/02/2027" (só com rótulo limpo) e "até 60 (sessenta) dias a partir da
    publicação" (conta da data do DOU). Data sem ano vai para o ano seguinte quando cairia antes da publicação; período
    que acabou antes da publicação é ignorado;
  - **salário** (`salaryFromNotice`): o maior valor de R$ 1.000 a R$ 100.000 nos 700 caracteres depois de
    "remuneração", "vencimento", "subsídio", "soldo"…, cortando onde começa a taxa/isenção (as tabelas do DOU põem o
    valor várias células depois do cabeçalho; tabela com "(R$)" no cabeçalho traz as células sem "R$");
  - **cargos** (`rolesFromNotice`): linha a linha (o cabeçalho em maiúsculas e o preâmbulo são linhas separadas), depois
    de "cargo(s) de", "Cargo 1:", "denominação de", "vagas de", "Professor do Magistério Superior/EBTT"; só palavras
    com maiúscula e os conectores entre elas, cortando no primeiro "as atividades…", "O Diretor…", número ou "R$"; o
    nome precisa começar por uma palavra de cargo conhecida (Analista, Técnico, Professor, Auditor, Especialista…);
    "A e B" só vira dois cargos quando B também começa por palavra de cargo; maiúsculas viram "Título Próprio"; até 10;
  - **vagas** ("12 vagas", "Total de vagas 1 (uma)", ou "cadastro de reserva"; não conta "vagas reservadas"),
    **escolaridade** (nos primeiros 30 mil caracteres; "graduação" só como "graduação em"/"diploma de graduação", porque
    na Marinha "graduação" é posto), **banca** (lista das mais comuns, procurada só nos primeiros 30 mil caracteres;
    universidade que faz o próprio concurso fica sem banca), **UF** (do `artCategory`, do `Identifica` e do começo do
    texto, ignorando "horário de Brasília/DF"; órgão federal sem UF fica `nacional`).
  - **Órgão** = a instituição mais específica do `artCategory`, pulando subunidades (Pró-Reitoria, Secretaria-Adjunta,
    Subsecretaria, Diretoria, Campus…). **Título** = "órgão: Identifica" (até 140 caracteres); `Identifica` sem
    número ("EDITAL DE 17 DE DEZEMBRO DE 2026") ganha a linha do cabeçalho entre parênteses. **Resumo** = cabeçalho +
    a frase "torna pública a realização…", sem a base legal. **Link** = `pdfPage` trocado para `https://` (o mesmo
    visualizador responde em https; o XML não traz o endereço amigável do in.gov.br).

#### Medição nos arquivos reais (17, 18 e 21/12/2026, seção 3)

Os ZIPs ficam em `.fixtures/dou/` (fora do git; o repositório é público e eles não entram). Gabarito: leitura manual
de todos os atos que citam "concurso público" ou "processo seletivo" (58, 72 e 81 por dia), pelo cabeçalho e pelo
começo do texto.

| Dia | Aberturas reais | Antes: itens (certos) | Depois: itens (certos) | Depois: com fim das inscrições / salário / banca / cargos |
|---|---|---|---|---|
| 17/12 | 1 (UFU 206 + 15 complementares) | 10 (1 + 5 complementares soltos) | 1 (1) | 1 / 1 / 0 / 1 |
| 18/12 | 3 (Receita Federal, UFMG 2867, Marinha CPAEAM) | 8 (3) | 3 (3) | 3 / 3 / 1 / 2 |
| 21/12 | 3 (ANPD, UFMG 2865, UFR 19) | 10 (3) | 3 (3) | 2 / 3 / 1 / 3 |

Para medir de novo, um script fora do repositório lê cada ZIP com `parseDouArticle` e passa os atos a
`douItemsFromArticles` (o `douItemsFromZip` de `sources/dou.ts` importa `server-only` e não roda fora do Next).

Antes, 16 dos 28 itens eram falsos (retificações, prorrogações, convocações, inclusão *sub judice*, distribuição de
vagas do CPNU, editais da ENAP sobre o concurso de 2014, pós-graduação da UFPE) e só 7 tinham fim das inscrições,
1 salário e quase todos os cargos eram trechos de frase. Depois: precisão 7/7 e revocação 7/7 nesses três dias. Banca
só aparece onde há banca (FGV, Cebraspe); as universidades e a Marinha fazem o próprio concurso.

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

  A resposta lista, por fonte, `saved`, `dropped`, `removed`, `deadlinesUpdated`, `total` e `error`. Atenção: o banco local é o de
  produção ([../../decisions/0005-banco-hospedado-sem-supabase-local.md](../../decisions/0005-banco-hospedado-sem-supabase-local.md)).

## Arquivos

`src/lib/radar/sync.ts`, `source.ts`, `item.ts`, `text.ts`, `dou-xml.ts`, `deadline.ts`, `catalog-map.ts`, `pci-map.ts`,
`sources/catalog.ts`, `sources/dou.ts`, `sources/pci.ts`; `src/app/api/cron/radar/route.ts`; `vercel.json`.

## Testes

Unitários de cada parser e da validação (`deadline.test.ts`: atos de prorrogação, reabertura e retificação escritos
para o teste, os que não contam, casamento com o item, aplicação uma vez só, prazo no anexo e site das inscrições);
`tests/integration/radar-sync.test.ts` com o catálogo no banco real e a aplicação de atos de mudança em itens do DOU
(só o item certo muda, o mesmo ato não se aplica duas vezes).

## Limitações

- DOU: a resposta do INlabs para arquivo inexistente (404 ou outra coisa) ainda não apareceu na prática.
- DOU, extração: calibrada em só três dias (7 aberturas, quase todas federais e de professor); concursos de
  prefeituras, conselhos e estatais quase não aparecem na seção 3 desses dias. Lacunas conhecidas: cronograma fora do
  XML (UFR 19: o período está num anexo que não veio no texto) deixa o item sem prazo; vagas em tabela ("Vagas | 10")
  não são lidas; cargos que só aparecem em tabela, ou com nome fora da lista de palavras de cargo (ex.: "Aprendiz-
  Marinheiro" no CPAEAM), ficam vazios; um complementar publicado noutro dia que não cite "inscrição" é ignorado.
- DOU, prazo no anexo: o Radar só avisa que o prazo está no anexo; a data não é lida (o anexo não vem no XML).
- DOU, mudança de prazo: os três dias medidos não tinham nenhuma prorrogação de inscrições; as regras vêm de textos
  sintéticos no formato dos reais e precisam ser conferidas com os primeiros atos de verdade. Ato sem número de
  edital, com órgão escrito de outro jeito no `artCategory` ou publicado num dia sem cron não muda nada. Quem fez
  "Vou fazer esse" num item do DOU tem um concurso privado sem ligação com o item: a data dele não muda.
- Um dia que o cron não rodar não é lido depois (o DOU é lido dia a dia).
- A extração por regex erra: campos que não acha ficam vazios, e o cartão manda conferir no Diário Oficial.
