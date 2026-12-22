# Extração de prova e gabarito em PDF

## O que faz

Transforma o caderno de prova em questões e o gabarito oficial em respostas, **por código**: o texto é copiado do
PDF, nunca reescrito (spec §4.5). A IA, na etapa 5, só classifica.

## Onde

`src/lib/questions/extract/`:

- `pdf.ts` (servidor): lê cada página com `unpdf` (pdf.js para servidor) e devolve o texto com posição, tamanho da
  fonte e largura, e onde cada imagem é desenhada (seguindo a matriz de transformação).
- `lines.ts` (puro): junta os pedaços em linhas na ordem do PDF, tira cabeçalho e rodapé (linhas que se repetem
  perto do topo ou do pé da maioria das páginas, e número de página solto), marca a coluna e a margem de cada
  linha, monta parágrafos em Markdown.
- `booklet.ts` (puro): `extractBooklet(pages)` escolhe o formato e separa as questões.
- `answer-key.ts` (puro): `parseAnswerKey(pages)` e `matchSection(seções, caderno)`.

## Fluxo

1. **Formato**: certo/errado quando o caderno manda "julgue os itens" (Cebraspe) e quase não há "(A)"; senão,
   múltipla escolha.
2. **Múltipla escolha** (FGV e parecidas): a questão começa numa linha só com o número **seguinte** ao da anterior
   (a sequência evita confundir com números do texto); depois o enunciado e "(A)" a "(E)". Título em fonte maior
   (≥ 1,3× o corpo) é a matéria da seção e vira sugestão de classificação. Letra repetida por erro de impressão
   (há caderno real da FGV com duas "(C)") vira a alternativa seguinte, e a questão é marcada para conferência.
3. **Certo/errado** (Cebraspe): o item começa com o número seguinte na margem da coluna e o texto recuado; as
   linhas do item mantêm esse recuo. Linhas na margem (ou com recuo de parágrafo) são texto-base: o bloco entre
   dois itens vira um `question_context` dos itens seguintes, até o próximo texto-base. Títulos como
   "-- CONHECIMENTOS BÁSICOS --" separam blocos e descartam as instruções da capa.
4. **Figura**: a imagem pertence à última questão (ou texto-base) que começou antes dela na ordem de leitura;
   logotipos no cabeçalho, no rodapé ou abaixo de todo o texto da coluna não contam. Também é marcada como figura a
   questão que fala de "figura/gráfico/tabela… a seguir" ou de trecho "sublinhado/grifado/em negrito": a formatação
   não vem no texto, então quem lê precisa ver a página. Cada questão guarda `region` (página e retângulo) para
   mostrar esse recorte.
5. **Dúvidas** (`flags`): `options` (menos de 4 alternativas ou letra repetida), `short` (enunciado curto demais),
   `figure`; mais os números que faltam na sequência (`missing`) e as páginas digitalizadas sem texto
   (`scannedPages`, que pedem OCR).
6. **Gabarito**: em cada página, de cima para baixo, juntando o que está na mesma altura; uma linha de números
   ("1 2 3 …") seguida de uma de respostas do mesmo tamanho é uma grade; "X", "*" ou "NULA" é anulada. O título da
   seção são as até 3 linhas antes da grade (cargo, tipo, código do caderno); linhas que se repetem em todas as
   páginas ficam de fora. Seção com A, B ou D é múltipla escolha; só C/E, certo/errado.
7. **Qual seção é do caderno**: pelo código do caderno do Cebraspe (`106_PF_CB2_01`) quando aparece no nome do
   arquivo; senão, pelas palavras do título da seção que aparecem no nome do arquivo e no **cabeçalho** da capa (os
   300 primeiros caracteres; as instruções abaixo só atrapalham). Cada palavra do título que não aparece desconta
   meio ponto, para um título longo ("Tecnologia da Informação") não ganhar de "Economia"; palavras vazias ("da",
   "de", "nível"…) não contam; o "tipo" (1, 2…) vale ±3. O texto da capa vem de `pageText`, que cola pedaços
   impressos lado a lado: a FGV usa versalete, que chega como "E" + "CONOMIA". A pessoa confirma na conferência.

## Testes

- `src/lib/questions/extract/real-pdfs.test.ts` roda com provas reais guardadas **fora do git** em
  `.fixtures/provas/` (pula se não estiverem lá). Baixe com:
  ```bash
  mkdir -p .fixtures/provas && cd .fixtures/provas
  curl -sSLO https://conhecimento.fgv.br/sites/default/files/concursos/cns105-analista-judiciario-economia-t01.pdf
  curl -sSLO https://conhecimento.fgv.br/sites/default/files/concursos/analista-tributario-rfb200-tipo-1.pdf
  curl -sSLO https://conhecimento.fgv.br/sites/default/files/concursos/tjmt_servidor_gabarito_definitivo.pdf
  curl -sSLO https://cdn.cebraspe.org.br/concursos/PF_25/arquivos/106_PF_CB2_01.pdf
  curl -sSLO https://cdn.cebraspe.org.br/concursos/PF_25/arquivos/106_PF_016_01.pdf
  curl -sSLO https://cdn.cebraspe.org.br/concursos/PF_25_ADM/arquivos/094_PF_CB1_01.pdf
  curl -sSL -o gab_106_PF_CB2_01.pdf https://cdn.cebraspe.org.br/concursos/pf_25/arquivos/D0F881898A969B6733B878291FC1201E6CFE079281391E04B7EE322628BC888C.pdf
  ```
  Confere: 70 questões com 5 alternativas (FGV/TJ-MT), 60 com a matéria de cada seção (FGV/Receita), 60 itens com
  texto-base (Cebraspe/PF), sequência sem buracos, e os gabaritos (21 seções da FGV, código do caderno no
  Cebraspe, anuladas), inclusive a escolha da seção pela capa real da FGV, sem ajuda do nome do arquivo.
- **Conferência contra o PDF (2026-12-22)**: as 20 primeiras questões da FGV (TJ-MT, Economia, tipo 1) e os 20
  primeiros itens do Cebraspe (PF 2025, CB2), enunciado, alternativas e texto-base, comparados com o texto extraído
  por outro leitor (`pypdf`, ignorando espaços): **nenhuma diferença**. Gabaritos das duas conferidos contra o
  arquivo oficial, inclusive anuladas (FGV questão 7; Cebraspe item 37).

## Limitações

- Sublinhado, negrito e itálico não vêm do PDF: por isso a questão que os cita mostra o recorte da página.
- Fórmulas montadas com várias linhas (chaves, frações) saem em linha; a questão com figura mostra a página.
- PDF só de imagem precisa de OCR: a extração avisa (`scannedPages`) e a prova não é processada (OCR fica como
  pendência).
- Bancas com outro leiaute caem no parser de múltipla escolha e podem precisar de ajuste; a conferência é a rede de
  segurança.
