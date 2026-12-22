# Provas anteriores do concurso: procurar, importar ou pedir ajuda

## O que faz

Spec §4.5, "De onde vêm as provas, nesta ordem". Dentro do concurso, mostra as provas da banca que já estão no banco
(as mais próximas do cargo primeiro) e três caminhos para conseguir mais:

1. **Procurar na web** (só com busca na web ligada): a IA pesquisa provas anteriores da banca para o cargo e devolve
   órgão, ano, cargo, página da prova e, quando públicos, os links dos PDFs do caderno e do gabarito definitivo. Com
   a PCI autorizada, lista também as provas da PCI (só links de página).
2. **Importar PDF público**: o servidor baixa o caderno (e o gabarito, se informado) a partir de um link e abre o
   envio de sempre ([upload_and_review.md](upload_and_review.md)) com os arquivos já anexados.
3. **Pedido de ajuda** (sempre, sem IA): diz qual prova falta, dá o link da página (ou do site da banca), explica o
   que baixar e abre o envio com banca, ano, órgão e cargo preenchidos.

O passo "uma vez por dia, procure provas novas" (Manter atualizado) só tem o ponto de encaixe; ver abaixo.

## Onde

| Rota | O que mostra |
|---|---|
| `/concursos/[id]/questoes/provas` | "No banco" (provas da banca, com contagem e marcas "Mesmo cargo", "Cargo parecido", "Mesmo órgão", "Em conferência (sua)"), cartão "Não achou o PDF? Envie você mesmo", "Procurar na web" e "Importar PDF público". No computador, banco e busca lado a lado |
| `/concursos/[id]/questoes` | botão **Provas anteriores** (no lugar do antigo "Enviar prova", que agora fica dentro dessa página e em `/questoes/provas`) |
| `/questoes/provas/nova?…` | o envio aceita dados e arquivos preenchidos pela URL (abaixo) |

A página exporta `maxDuration = 300`: a busca na web tem 120 s de orçamento e a importação até 60 s por arquivo.

## Fluxo

**No banco.** `bancaPriorExams(banca)` lê `prior_exams` da banca do concurso: publicadas e não ocultas, mais as que a
própria pessoa ainda está conferindo; contagem de questões por `prior_exam_question_counts`. `rankPriorExams` ordena
por semelhança com o cargo (palavras do nome, sem acento e sem "de", "área", "cargo"…; Jaccard ≥ 0,6 "Mesmo cargo",
≥ 0,25 "Cargo parecido"), depois mesmo órgão, depois o ano mais recente. Banca com originais ocultas pelo admin: só um
aviso. Concurso sem banca: lista vazia, os outros caminhos continuam.

**Procurar na web** (`searchPriorExamsAction`). Aparece só quando `webSearchAvailable()` (ou com a PCI ligada).
Chama `webSearch` (tarefa leve) com o prompt de `webSearchPrompt`: dados do concurso entre `<concurso>` como dados,
as provas que o banco já tem (para não repetir), pedido de Markdown simples sem HTML e "nunca invente um link".
A resposta aparece:

- em Markdown sem HTML (`skipHtml`) e sem imagens (o modelo não escolhe hosts para o navegador buscar); links
  abrem em nova aba com `rel="noopener noreferrer nofollow"`;
- com as **fontes** (podem ser links de redirecionamento do Google, `vertexaisearch.cloud.google.com/…`, que levam
  à página real);
- com as **Sugestões de pesquisa** do Google (`suggestionsHtml`) num `iframe` `srcDoc` com
  `sandbox="allow-popups allow-popups-to-escape-sandbox"` (sem scripts), exatamente como o Google manda: os termos
  proíbem modificar ou misturar conteúdo com as sugestões, então nada é acrescentado ao HTML;
- com os **PDFs citados** na resposta (`pdfLinksIn`) e os botões "Usar como caderno" / "Usar como gabarito", que
  preenchem o formulário de importação.

**Nada é guardado**: os termos do "Grounding with Google Search" proíbem armazenar ou fazer cache do resultado e
pedem que ele seja mostrado sem alteração, com as sugestões, só para quem perguntou. O resultado vive só no estado
da tela. A busca gasta a cota de IA (cada consulta pesa como uma resposta longa, ver `src/lib/ai`). Erros de IA
aparecem com `aiErrorMessage`.

Com `PCI_AUTHORIZED=on` (decisão [0011](../../decisions/0011-radar-pci-depende-de-autorizacao.md)), a mesma ação
chama `searchPciProvas("banca cargo")` e lista até 20 provas com "Abrir na PCI" (a página; a PCI bloqueia PDFs para
robôs no `robots.txt`).

**Importar PDF público** (`importPublicPdfAction`). Campos: link do caderno (obrigatório), do gabarito e da página
(opcionais), banca, ano, órgão e cargo (preenchidos com os do concurso). O servidor:

1. baixa o caderno com `fetchPublicPdf` (regras abaixo); não deu → erro no campo dizendo o motivo e o **cartão de
   ajuda** com os dados digitados e o link tentado;
2. calcula o SHA-256 e procura `prior_exams.booklet_sha256` ("Reconheça arquivo repetido"): já existe → abre a prova
   que existe (`?aviso=prova-repetida`), sem guardar nada;
3. baixa o gabarito, se houver (falhou → erro no campo; dá para deixar em branco e anexar depois);
4. grava os PDFs no bucket `provas` em `<id da pessoa>/<uuid>.pdf`, com o cliente da própria pessoa (o mesmo
   caminho e a mesma policy do envio pelo navegador);
5. redireciona para `/questoes/provas/nova` com `caderno`, `caderno_nome`, `gabarito`, `gabarito_nome`, `banca`, `ano`,
   `orgao`, `cargo` e `link` (página informada, ou o endereço final do caderno). Lá a pessoa confere os dados e envia;
   dali em diante é o fluxo de sempre (extração, gabarito pela parte certa, conferência, publicação). O nome do
   arquivo (do `Content-Disposition` ou da URL) segue junto porque a escolha da parte do gabarito usa o nome do
   caderno.

**O envio com dados preenchidos.** `parseUploadPrefill` só aceita caminhos na pasta da própria pessoa e no formato
do envio pelo navegador (`<id>/<uuid>.pdf`; `uploadExam` confere de novo), ano com 4 dígitos, link http(s) até 500
caracteres e textos no tamanho do formulário. Arquivo já guardado aparece como "baixado do link", com "Trocar PDF"
(volta ao envio normal). Sem parâmetros, a página é a de sempre (o `scripts/smoke.mjs` usa assim).

**Arquivo que ninguém usou.** Se a pessoa sai sem enviar, o PDF baixado fica sem prova apontando para ele e a limpeza
diária (`orphan_uploads`, arquivos com mais de 24 h) apaga. A limpeza imediata do `PdfUpload` ao sair da página não
vale para ele, de propósito: a pessoa pode voltar pelo histórico.

**Pedido de ajuda** (`helpRequest`, `PriorHelpCard`). Sempre na coluna do banco ("Não achou o PDF? Envie você
mesmo"), com banca, órgão e cargo do concurso; depois de uma importação que falhou, de novo abaixo do formulário, com
os dados digitados e o link tentado. Mostra a prova que falta ("Prova FGV · 2024 · TJMT · Analista"; sem ano, "a mais
recente que você encontrar"), o link da página ou o `bancas.website`, um link de pesquisa no Google (só um link,
quem pesquisa é a pessoa), o que baixar (caderno de questões com texto e gabarito definitivo) e o botão **Enviar os
arquivos** com tudo preenchido.

## Regras do download e por quê

`src/lib/prior-search/fetch.ts`, com as partes puras em `net.ts`, `robots.ts` e `pdf.ts`.

- **Só `https://`, porta padrão, sem usuário/senha no link.** O site não baixa nada em texto claro nem em portas
  de serviços internos.
- **Só endereço público (contra SSRF).** O nome é resolvido no momento da conexão por um `lookup` próprio: se
  **qualquer** endereço do host for privado, loopback, link-local (inclusive 169.254.169.254, dos metadados de
  nuvem), CGNAT, documentação, multicast ou reservado, a conexão não acontece. IPv6 só global (2000::/3, menos
  documentação, Teredo e 6to4); IPv4 dentro de IPv6 é julgado como IPv4. Como a checagem é na conexão, uma
  resposta de DNS não troca para um IP interno depois de conferida. IP literal privado e nomes locais
  (`localhost`, `.local`, `.internal`, sem ponto) param antes.
- **Redirecionamentos seguidos à mão, no máximo 5**, cada salto conferido de novo (https, porta, IP, robots).
- **`robots.txt` respeitado** para o nosso agente (`ConcursosCheatsheet`, nome do site sem espaços): grupo do nosso
  agente ou, sem ele, o `*`; `Allow`/`Disallow` com `*` e `$`; vence a regra mais longa e, no empate, `Allow`
  (RFC 9309). Robots inexistente (4xx) libera; erro 5xx, falta de resposta ou redirecionamento que não seguimos
  **recusa** (a RFC manda supor que tudo está proibido). Lido uma vez por origem em cada importação, até 512 KB.
- **Sem cookies, sem login, sem contornar bloqueio.** Nenhum cabeçalho de sessão vai junto; 401, 403, 407 e 429
  viram "o site pediu login ou bloqueou o acesso" e o cartão de ajuda. CAPTCHA chega como página HTML e cai na regra
  seguinte.
- **Precisa ser PDF.** `text/html` é recusado sem ler o corpo; nos outros casos decide o começo do arquivo
  (`%PDF-` no primeiro 1 KB), conferido assim que chega o primeiro quilobyte: uma página de login não é baixada
  inteira. O `Content-Type` sozinho não basta porque muitos sites mandam `application/octet-stream`, e um PDF que não
  começa com `%PDF-` não seria lido pela extração de qualquer forma.
- **Até 50 MB** (o mesmo limite do envio pelo navegador): `Content-Length` maior é recusado antes; sem ele, a leitura
  para ao passar do limite.
- **60 s** para tudo (robots, saltos e corpo); o robots tem 15 s dentro disso.
- **User-Agent descritivo**: `ConcursosCheatsheet/1.0 (prior exam PDFs fetched on a user's request; +<site>)`, com
  o endereço de `NEXT_PUBLIC_SITE_URL` quando existe. Nada pessoal.

Isso é diferente de "raspar as páginas das bancas" (proibido pela spec e pela decisão 0011): o servidor só baixa o
arquivo que a pessoa escolheu, um por vez, e obedece ao `robots.txt`.

## Manter atualizado (ponto de encaixe)

`src/lib/prior-search/daily.ts` → `checkNewProvas()`: só roda com `pciEnabled()`; com o cliente admin, lê as bancas e
cargos estudados (`user_exams` → `exams.banca_id` + `exam_roles`), monta os termos (`searchTerms`: "banca cargo", sem
repetir, no máximo 40), pergunta à PCI termo a termo e devolve as provas que ainda não estão em `prior_exams` pela
mesma banca, ano e órgão (`newProvas`). **Nenhum cron chama essa função ainda**: a busca na web não pode alimentar
uma rotina (os termos do Google proíbem guardar o resultado) e a PCI espera a autorização por escrito. Os avisos
("Saiu prova nova da sua banca") são da etapa 8.

## Arquivos

- `src/app/(app)/concursos/[id]/questoes/provas/{page.tsx,actions.ts,prior-search.tsx}`
- `src/components/questions/prior-help-card.tsx`
- `src/lib/prior-search/`: `model.ts` (puro: semelhança, ordenação, link do envio, pedido de ajuda, prompt, PDFs
  na resposta, termos e comparação do dia), `fetch.ts` (download), `net.ts`, `robots.ts`, `pdf.ts`, `errors.ts`
  (mensagens), `queries.ts`, `daily.ts`
- `src/app/(app)/questoes/provas/nova/{page.tsx,upload-exam-form.tsx}`: dados e arquivos preenchidos pela URL

## Testes

- `src/lib/prior-search/robots.test.ts`: grupos, `*` e `$`, regra mais longa, empate com `Allow`, query string,
  escapes e acentos, `/robots.txt` sempre liberado, o bloqueio de PDFs da PCI.
- `src/lib/prior-search/net.test.ts`: faixas privadas IPv4/IPv6 (inclusive IPv4 dentro de IPv6, metadados de
  nuvem, `0x7f000001`), esquema, porta, credenciais, nomes locais.
- `src/lib/prior-search/pdf.test.ts`: cabeçalho `%PDF-`, limite de tamanho com corpo falso (para na hora e cancela),
  página HTML abandonada no primeiro quilobyte, nome do arquivo.
- `src/lib/prior-search/model.test.ts`: semelhança de cargo e órgão, ordenação, link do envio de ida e volta,
  caminhos de outra pessoa recusados, pedido de ajuda, prompt, PDFs na resposta, termos do dia e provas novas.
- Download real: uma vez, em 2026-12-22, um PDF de domínio público do governo dos EUA (formulário W-9 em
  `irs.gov/pub/irs-pdf/`, cujo `robots.txt` permite): robots, download e leitura passaram.

## Limitações

- **Busca na web não testada ao vivo**: no plano gratuito do Gemini a busca responde 429; ela fica desligada
  (`AI_WEB_SEARCH`) e o painel não aparece. O formato das fontes e das sugestões vem da documentação do Gemini.
- A PCI está desligada (sem autorização); a parte dela não foi chamada.
- Não há limite de importações por pessoa além do login; cada importação baixa no máximo 2 arquivos de 50 MB.
- A importação e o envio pré-preenchido não foram conferidos no navegador por este trabalho (prints e smoke ficam
  com quem fecha a etapa).
- PDF que a pessoa não usar fica até a limpeza diária (24 h).
