# Propostas da IA

## O que faz

Toda mudança que a IA sugere vira uma proposta (regra 2 do produto): fica **pendente** até a pessoa aceitar ou
recusar. Recusar não muda nada. Aceitar aplica a mudança com as permissões da própria pessoa (RLS).

## Onde

- Tipos e payloads: [src/lib/proposals/schemas.ts](../../../src/lib/proposals/schemas.ts).
- Criar, aceitar, recusar, listar: [src/lib/proposals/apply.ts](../../../src/lib/proposals/apply.ts).
- Cartão com Aceitar/Recusar: `ProposalCard` e `ProposalPreview` em
  [src/components/proposals/](../../../src/components/proposals/); a action genérica `decideProposalAt(paths, id)` em
  [src/lib/proposals/actions.ts](../../../src/lib/proposals/actions.ts). Aparecem no chat ([chat.md](chat.md)), em
  "Preparar com IA" ([prepare.md](prepare.md)) e no leitor do material (propostas pendentes daquele material,
  `pendingForMaterial`). As dúvidas salvas usam um cartão próprio, mais simples
  ([../questions/doubts.md](../questions/doubts.md)).

## Tipos

| `kind` | O que aplica |
|---|---|
| `schedule_days` | cria o cronograma se não houver; cada dia enviado **substitui o dia inteiro** (sessão, blocos, leituras, tópicos). Dia com bloco concluído não muda (o resultado diz quantos ficaram de fora). Leituras só de materiais da pessoa; tópicos achados pelo nome no edital do cargo |
| `material_new` | material Markdown com `ai_generated = true` e `reviewed = false` ("gerado por IA, não revisado"), ligado ao concurso e aos tópicos citados; `sourceMaterialId` guarda a anotação ou o PDF de origem |
| `material_global` | liga um material da biblioteca comum à biblioteca da pessoa, ao concurso e aos tópicos (linha de ligação, sem copiar o texto; [../materials/ai_materials.md](../materials/ai_materials.md)) |
| `material_append` | acrescenta texto depois de uma seção de primeiro nível (ou no fim) e salva uma versão nova com autor `ai`. **"Apenas adicione" conferido em código**: `onlyAdds(antes, depois)` exige que todas as linhas antigas continuem, na mesma ordem ([append-only.ts](../../../src/lib/materials/append-only.ts)). Num material da biblioteca comum, aceitar vira pedido de acréscimo para o admin |
| `question_list` | lista de questões no concurso, só com as questões que a pessoa ainda consegue ver |
| `mock_exam` | simulado do banco pelas regras do edital (`createBankMock`, [../mocks/bank_mock.md](../mocks/bank_mock.md)): prova completa ou N questões, tempo do edital, outro tempo ou sem cronômetro. O cronômetro só começa quando a pessoa clica em Começar |

## Regras e detalhes

- O payload é validado com zod ao criar **e de novo ao aceitar** (o que está no banco não é confiável).
- Aceitar primeiro troca o status de `pending` para `accepted` com `eq status pending`: dois cliques aplicam uma vez
  só. Se a aplicação falhar, o status volta a `pending` e a pessoa vê o erro.
- `result` guarda a mensagem e o link do que foi criado (cronograma, material, lista).
- Uma proposta de outro concurso ou de outra pessoa não aparece nem pode ser decidida (RLS de `ai_proposals`).

## Testes

- `src/lib/materials/append-only.test.ts`; `tests/integration/rls-ai.test.ts` (propostas privadas);
  `scripts/smoke-ai.mjs` (aceitar um cronograma do chat, um material de "Preparar com IA" e um cronograma montado
  com a IA).
