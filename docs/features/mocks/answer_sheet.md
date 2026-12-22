# Prova em PDF com folha de respostas

## O que faz

Para uma prova que não está no banco: a pessoa envia o PDF, diz quantas questões e o formato, e responde numa folha
ao lado do arquivo, com cronômetro. O gabarito é digitado ou colado agora ou depois de terminar.

## Onde

`/concursos/[id]/simulados/novo?modo=pdf` (`SheetMockForm`), `createSheetMockAction` → `createSheetMock`; a folha é
`AnswerSheet` (`src/components/mocks/answer-sheet.tsx`); o gabarito depois, `KeyForm` no resultado.

## Fluxo

1. Envia o PDF pelo `PdfUpload` direto para o Storage (bucket privado `simulados`, `<id do dono>/<uuid>.pdf`, nunca
   pela Vercel).
2. Informa número de questões (1–500), formato, desconto por erro (padrão 1 em certo/errado, 0 em múltipla escolha),
   gabarito opcional e cronômetro.
3. O servidor confere que o arquivo está na pasta da pessoa, grava `kind = 'sheet'`, `sheet_path`, `sheet_format`,
   `sheet_key` (se veio) e um item por número.
4. No modo prova: **computador** (≥ lg) mostra o PDF (iframe com link assinado, como no leitor de materiais) e a folha
   lado a lado; **celular** tem as abas "Prova" e "Folha" — a "Prova" desenha as páginas do PDF no navegador
   (`PdfPages`, com `unpdf`, página a página quando chega perto) e tem "Abrir PDF".
5. Depois de finalizar, o resultado avisa quantas estão "sem gabarito" e mostra o campo para digitar ou colar; salvar
   grava `sheet_key` e o banco corrige de novo. Com o gabarito completo, "Corrigir o gabarito" fica num `details`.

## Regras e detalhes

- Formatos aceitos no gabarito (`parseKey`): "CEECE…", "A B C…", ou numerado ("1 C", "2-E", "3) A"); X, `*` ou
  "anulada" = anulada. O gabarito salvo volta para o campo como texto que o `parseKey` lê de novo (`keyToText`).
- Tocar de novo na letra marcada deixa em branco.
- O gabarito digitado nunca vai para a página durante a prova.
- Excluir o simulado apaga o PDF; arquivo enviado e não usado sai na limpeza diária.

## Arquivos

`src/components/mocks/answer-sheet.tsx`, `src/components/mocks/pdf-pages.tsx`, `src/components/mocks/key-form.tsx`,
`src/components/pdf-upload.tsx` (aceita o bucket `simulados`), `src/lib/mocks/create.ts`.

## Testes

`tests/integration/mocks-build.test.ts` (caminho fora da pasta recusado; gabarito numerado com lacuna);
`tests/integration/rls-mocks-essays.test.ts` (correção pelo gabarito digitado e de novo ao mudar).
