# Excluir a conta

## O que faz

Apaga a conta e todos os dados privados: linhas no banco e arquivos no Storage.

## Onde

Cartão "Excluir conta" em `/conta` (`DeleteAccountForm`, num `AlertDialog`), action `deleteAccount` em
[actions.ts](../../../src/app/%28app%29/conta/actions.ts).

## Fluxo

1. A pessoa digita `EXCLUIR` e a senha (`deleteAccountSchema`); a senha é conferida sem mexer na sessão.
2. `deleteUserFiles` apaga, com o cliente admin, tudo em `<user id>/…` de cada bucket de `PRIVATE_BUCKETS` (hoje
   `materials`) e, no bucket `editais`, os PDFs da pessoa que nenhum concurso público usa
   ([delete-user-data.ts](../../../src/lib/account/delete-user-data.ts)); no bucket `provas`, os PDFs de provas
   ainda em conferência, e as provas em conferência (as **publicadas** ficam no banco, com o PDF). Depois
   `deletePrivateExams` apaga os concursos privados que ela criou. Se os arquivos falharem, nada é excluído.
3. `auth.admin.deleteUser`: as tabelas privadas caem por `on delete cascade` (respostas, marcas, listas, questões
   próprias). Os números anônimos das questões (`question_stats`) continuam.
4. Sai da sessão e vai para `/?aviso=conta-excluida`.

## Regras e detalhes

- **Toda tabela privada nova** referencia `auth.users` (ou `profiles`) com `on delete cascade`; **todo bucket privado
  novo** entra em `PRIVATE_BUCKETS`. Sem isso, a exclusão deixa dados para trás.
- A tela promete que publicações no fórum ficam anônimas: o fórum (etapa 8) precisa de `on delete set null` no autor.

## Testes

`rls-profiles.test.ts` confere a cascata de `profiles`; `rls-questions.test.ts`, a exclusão de quem tem questão
própria marcada como difícil (o gatilho das marcas já impediu a exclusão).
