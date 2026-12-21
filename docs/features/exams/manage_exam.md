# Cadastrar, editar e excluir um concurso

## O que faz

Cria um concurso no catálogo (privado), o cargo e o "meu concurso" de uma vez; edita dados, cargo e edital em PDF;
exclui.

## Onde

`/concursos/novo` e `/concursos/[id]/editar`; actions `createExam`, `updateExam`, `deleteMyExam` em
[src/app/(app)/concursos/actions.ts](../../../src/app/%28app%29/concursos/actions.ts); formulário em `exam-form.tsx`.

## Fluxo

1. Campos: nome (obrigatório), órgão, banca, link oficial, inscrições até, data da prova, edital em PDF (opcional),
   cargo (obrigatório), vagas, salário. Validação em `examFormSchema`.
2. O PDF vai do navegador direto para o bucket `editais` ([../materials/pdf_upload.md](../materials/pdf_upload.md));
   a action só recebe o caminho e confere que é da pessoa e que o arquivo existe (`ownUploadedPdf`).
3. `ensure_banca` → insert em `exams` → `exam_roles` → `user_exams`. Se um passo falha, o concurso é apagado (nada
   pela metade). Vai para `/concursos/[id]/edital?aviso=concurso-criado`.
4. Editar: mesmo formulário; trocar ou remover o edital apaga o arquivo antigo depois de salvar.
5. Excluir: digita `EXCLUIR`. Apaga o meu concurso e, se era um concurso privado criado pela pessoa, o concurso e o
   PDF. Materiais ficam na biblioteca.

## Regras e detalhes

- Concurso público: o formulário de edição não abre (redireciona para o resumo).
- Ao excluir a conta, concursos privados criados pela pessoa também saem
  ([../account/delete_account.md](../account/delete_account.md)).

## Limitações

- Sem leitura automática do edital ainda (etapa 5): matérias e regras são digitadas.
- PDF enviado e formulário abandonado deixa um arquivo órfão no Storage (sem limpeza automática por enquanto).
