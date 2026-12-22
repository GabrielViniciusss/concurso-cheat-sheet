# Compartilhar materiais com amigos

## O que faz

Spec §4.4: o material é privado por padrão; quem o criou pode compartilhá-lo com outra conta, que **lê a versão
atual** ou **faz a própria cópia**. Quem recebe nunca edita, nunca liga o material aos próprios concursos e pode sair
do compartilhamento quando quiser; quem compartilhou pode parar a qualquer momento.

## Onde

- Dono: botão **Compartilhar** no leitor (`/materiais/[id]`), que abre o painel
  [share-material.tsx](../../../src/app/%28app%29/materiais/%5Bid%5D/share-material.tsx): campo de e-mail e lista de
  quem pode ler (pelo **nome de exibição**, nunca o e-mail), cada um com "Parar de compartilhar".
- Quem recebe: aviso `material_shared` (gatilho no banco, link `/materiais/<id>`); seção **Compartilhados comigo**
  em `/materiais` (mesmos filtros de busca e tipo, selo "De <nome>"); leitor somente leitura (`SharedReader` em
  [page.tsx](../../../src/app/%28app%29/materiais/%5Bid%5D/page.tsx)) com "Compartilhado por <nome>", **Fazer minha
  cópia** e **Sair do compartilhamento**.
- Actions em [actions.ts](../../../src/app/%28app%29/materiais/actions.ts): `shareMaterial`, `unshareMaterial`,
  `leaveShare`, `copyMaterial` (a mesma da cópia adaptada).
- Lógica: [sharing.ts](../../../src/lib/materials/sharing.ts) (busca da conta, listas, cópia do PDF) e
  [share-model.ts](../../../src/lib/materials/share-model.ts) (puro: validação, limites, mensagem neutra).

## Dados

Migration `supabase/migrations/20261227100000_forum_sharing_notifications.sql`:

- `material_shares (material_id, owner_id, recipient_id)`, única por material e pessoa; a chave estrangeira
  composta `(material_id, owner_id) → materials (id, owner_id)` garante que só o dono compartilha. O dono insere; o
  dono ou quem recebe apaga. Apagar a conta de qualquer um dos dois apaga a linha (cascata), e o material junto.
- Policies novas: quem recebe lê `materials` e `material_versions` daquele material. Ligações (`material_topics`,
  `user_exam_materials`), leituras do cronograma e o Storage continuam só do dono.
- Gatilho `material_shares_notify`: aviso para quem recebe.

## Fluxo

1. **Compartilhar**: `shareMaterial` chama `requireUser()`, confere que o material é da pessoa (`getOwnMaterial`),
   valida o e-mail (zod), recusa o próprio e-mail, aplica os limites (50 pessoas por material, 20 compartilhamentos
   por hora) e procura a conta (`findAccountIdByEmail`). Achou: insere o compartilhamento **com o cliente da própria
   pessoa** (RLS). Não achou, ou já estava compartilhado: não faz nada. Nos três casos a resposta é a mesma:
   "Se existir uma conta com esse e-mail, ela passa a ver o material e recebe um aviso."
2. **Ler**: `getMaterial` devolve o material a quem pode lê-lo e marca `isOwner`. Para quem recebe, o leitor esconde
   editar, histórico, ligações, IA, propostas, excluir e "marcar como revisado".
3. **PDF**: o arquivo fica na pasta do dono no bucket privado `materials`, que quem recebe não lê. `materialPdfUrl`
   assina com o cliente admin uma URL de **15 minutos**, só depois que o material veio pelo cliente da pessoa (RLS
   deixou ler) e só se o caminho está na pasta do dono do material.
4. **Fazer minha cópia** (`copyMaterial`): cria um material da pessoa com o conteúdo atual, título "(cópia)" e
   `source_material_id` apontando para o original. PDF: o servidor copia o arquivo (cliente admin, mesmas duas
   checagens) para `<id de quem recebe>/<uuid>.pdf`. Um material da biblioteca comum compartilhado vira, em vez de
   cópia, a ligação da própria pessoa ao mesmo texto comum (botão "Adicionar à minha biblioteca"), como em
   [ai_materials.md](ai_materials.md).
5. **Sair** (`leaveShare`) apaga a linha de quem recebe e volta para `/materiais?aviso=compartilhamento-encerrado`.
   **Parar de compartilhar** (`unshareMaterial`) apaga a linha do dono. Cópias já feitas continuam de quem as fez.

## Decisão: buscar a conta pelo e-mail sem revelar quem tem conta

- A busca usa a API de administração do Auth (`GET /auth/v1/admin/users?filter=<e-mail>`, busca por trecho do
  e-mail) com a chave secreta, só no servidor, e confere o endereço exato. O `supabase-js` não expõe o parâmetro
  `filter`, por isso a chamada é direta; se o Supabase mudar esse comportamento, o teste de integração quebra.
  Alternativas descartadas: `listUsers` paginado (lê a base inteira a cada compartilhamento) e uma função no banco
  sobre `auth.users` (expõe a tabela de contas a uma função chamável; ficaria para uma migration se a busca da API
  deixar de existir).
- A resposta do formulário é a mesma em todos os casos e nenhuma tela lista e-mails. **O que ainda revela:** depois
  de compartilhar, a lista "Quem pode ler" mostra o nome de exibição da conta encontrada, ou seja, quem digita um
  e-mail descobre que ele tem conta (e o nome escolhido). É inevitável se o dono precisa ver com quem compartilhou.
  Para dificultar a varredura: limite de 20 por hora e 50 por material, e quem recebe é avisado, então a varredura
  não é silenciosa. A diferença de tempo entre achar e não achar também existe e foi aceita.

## Auditoria das consultas de materiais (etapa 8)

Com a policy nova, "o que o RLS devolve" deixou de ser "só meus". Conferido:

- Filtram por dono agora: `listMaterials` (biblioteca, materiais do concurso, "trazer da biblioteca", leituras do
  cronograma, contexto do chat), `getGlobalMaterial` e `linkGlobalMaterial` (a linha de ligação à biblioteca comum,
  que podia vir em dobro).
- Usam `getOwnMaterial` (recusam material compartilhado): páginas editar, histórico e ligar; actions
  `updateMaterial`, `restoreVersion`, `deleteMaterial`, `saveLinks`, `setExamLink` (ao ligar), `markReviewed` (filtro
  por dono) e a IA do material (`proposeImprovements`, `proposeMaterialFromSource`).
- Já filtravam por dono: busca de dúvidas e inéditas, "acrescentar dúvida ao material", ferramenta de acréscimo do
  chat, aplicar proposta de acréscimo. Seguros por outra tabela só do dono: `getTopics` e cobertura
  (`material_topics`), materiais do concurso no chat (`user_exam_materials`), leituras do cronograma (chave composta
  com o dono).
- O banco já recusava escrita de quem recebe (policies de update/delete/insert continuam só do dono); as checagens
  acima dão a mensagem certa e evitam chamadas de IA à toa.

## Testes

- `tests/integration/material-sharing.test.ts`: busca exata pelo e-mail; resposta neutra igual para conta existente,
  inexistente e repetida; só o dono compartilha; lista pelo nome; listas "meus" sem os compartilhados; URL do PDF
  para quem recebe e a guarda da pasta; cópia do PDF na pasta de quem recebe; quem recebe não apaga nem liga; sair e
  parar de compartilhar.
- `tests/integration/rls-forum-sharing.test.ts`: as policies (só aquele material e suas versões; sem edição).
- `src/lib/materials/share-model.test.ts`: validação do e-mail, correspondência exata, pasta do dono, título da cópia.
