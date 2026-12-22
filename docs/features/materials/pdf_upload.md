# Envio de PDF

## O que faz

Manda PDFs do navegador direto para o Supabase Storage, sem passar pela Vercel (limite de corpo das funções e custo).

## Onde

[src/components/pdf-upload.tsx](../../../src/components/pdf-upload.tsx) (`PdfUpload`) no formulário de material e no
de concurso; conferência no servidor em [src/lib/storage.ts](../../../src/lib/storage.ts) (`ownUploadedPdf`).

## Fluxo

1. A pessoa escolhe o arquivo; o componente confere tipo e tamanho (≤ 50 MB) e envia com o cliente do navegador para
   `<user id>/<uuid>.pdf` no bucket (`materials`, `editais`, `provas` ou `simulados`).
2. O caminho vai num campo oculto; a Server Action confere que começa pelo id de quem chama e que o arquivo existe.
3. Material/concurso salvo aponta para o caminho. Excluir o material (ou trocar o edital) apaga o arquivo.

## Regras e detalhes

- Policies do Storage: só se envia para a própria pasta; o bucket só aceita `application/pdf` até 50 MB (limite do
  plano gratuito por arquivo).
- **Arquivo enviado e não salvo é apagado.** No navegador, na hora: ao tirar o arquivo, trocar por outro ou sair do
  formulário sem enviá-lo (o componente marca o envio pelo evento `submit` do formulário e apaga no desmonte). O que
  escapa (aba fechada, envio que falhou e foi abandonado) sai na limpeza diária `/api/cron/limpar-uploads`: a função
  `orphan_uploads()` (só `service_role`, migration `20261222000000_orphan_uploads.sql`) lista PDFs com mais de 24 h
  sem material ou concurso apontando, e a rota os remove pela API do Storage
  ([src/lib/storage-cleanup.ts](../../../src/lib/storage-cleanup.ts)). Um edital de uma leitura com IA mexida nos
  últimos 7 dias não conta como órfão; a mesma limpeza apaga antes as tarefas de IA paradas há 30 dias
  (`delete_stale_ai_jobs`, migration `20261224120000_orphan_uploads_jobs.sql`).
- Contas excluídas levam os arquivos junto ([../account/delete_account.md](../account/delete_account.md)).
