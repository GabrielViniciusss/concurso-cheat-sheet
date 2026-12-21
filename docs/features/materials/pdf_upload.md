# Envio de PDF

## O que faz

Manda PDFs do navegador direto para o Supabase Storage, sem passar pela Vercel (limite de corpo das funções e custo).

## Onde

[src/components/pdf-upload.tsx](../../../src/components/pdf-upload.tsx) (`PdfUpload`) no formulário de material e no
de concurso; conferência no servidor em [src/lib/storage.ts](../../../src/lib/storage.ts) (`ownUploadedPdf`).

## Fluxo

1. A pessoa escolhe o arquivo; o componente confere tipo e tamanho (≤ 50 MB) e envia com o cliente do navegador para
   `<user id>/<uuid>.pdf` no bucket (`materials` ou `editais`).
2. O caminho vai num campo oculto; a Server Action confere que começa pelo id de quem chama e que o arquivo existe.
3. Material/concurso salvo aponta para o caminho. Excluir o material (ou trocar o edital) apaga o arquivo.

## Regras e detalhes

- Policies do Storage: só se envia para a própria pasta; o bucket só aceita `application/pdf` até 50 MB (limite do
  plano gratuito por arquivo).
- Contas excluídas levam os arquivos junto ([../account/delete_account.md](../account/delete_account.md)).
