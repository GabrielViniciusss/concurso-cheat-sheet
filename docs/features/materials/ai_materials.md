# Materiais com IA e biblioteca comum

## O que faz

A IA escreve materiais em Markdown para os tópicos do edital, melhora um material existente e transforma uma anotação
ou um PDF num material. Materiais de tópico ficam numa **biblioteca comum** a todos (decisão
[0009](../../decisions/0009-materiais-globais.md)): quem estuda o mesmo assunto reaproveita o texto sem gastar cota.

## Onde

| Rota | O que é |
|---|---|
| `/concursos/[id]/preparar` | "Preparar com IA": gera os materiais que faltam, por matéria ([../ai/prepare.md](../ai/prepare.md)) |
| `/materiais/comum` | biblioteca comum, por matéria, com busca pelo título |
| `/materiais/comum/[id]` | leitor do material comum; "Adicionar aos meus materiais"; pedidos de acréscimo (o admin aprova ou recusa) |
| `/materiais/[id]` | "Melhorar com IA" (todo Markdown) e "Transformar … em material com IA" (anotação e PDF); propostas pendentes do material |

## Fluxo

1. **Material de tópico** (`ensureGlobalMaterial` em [global.ts](../../../src/lib/materials/global.ts)): procura um
   material comum da mesma matéria com o mesmo tópico (`topic_key` = texto do tópico sem acento e caixa, como
   `fold_text`). Se não há, o modelo pesado escreve (só o nome do tópico e da matéria vão no prompt, nada pessoal),
   `materialFromAi` confere que tem título e pelo menos duas seções, e grava com o cliente admin. Corrida entre duas
   pessoas: o insert duplicado falha na chave única e a segunda lê o da primeira.
2. Vira proposta `material_global`. Aceita, `linkGlobalMaterial` cria (ou reaproveita) a **linha de ligação** da pessoa
   em `materials` (`global_id`, `content` nulo) e a liga ao concurso e ao tópico. O texto vem sempre do material comum
   (`getMaterial` e `withTexts` juntam), então cronograma, leituras com seções, cobertura e chat funcionam igual.
3. **Melhorar com IA** (`proposeImprovements` em [ai.ts](../../../src/lib/materials/ai.ts)): a pessoa diz o que quer
   (opcional); a IA devolve de 1 a 3 acréscimos `material_append` (depois de qual seção, resumo, texto). Num material
   próprio, aceitar grava uma versão nova; num material comum, aceitar vira **pedido de acréscimo** para o admin
   (`global_material_requests`, origem `ai`), porque o texto é de todos.
4. **Transformar em material** (`proposeMaterialFromSource`): o texto da anotação, ou o texto do PDF (PDF escaneado é
   recusado com aviso), vira um Markdown organizado, proposto como `material_new` com `source_material_id` apontando
   para a origem e as mesmas ligações de tópico.
5. **Pedido de acréscimo aprovado** (`decideGlobalRequest`): o texto entra depois da seção indicada
   (`insertAfterSection`), `onlyAdds` confere que nada foi apagado e a versão sobe; recusar só marca o pedido.

## Regras e detalhes

- Material de IA nasce "Gerado por IA, não revisado". No comum, só o admin marca como revisado (`markGlobalReviewed`),
  e a marca vale para todas as linhas de ligação.
- Material comum não tem Editar nem Histórico (a página de edição redireciona ao leitor; o histórico dá 404). Para mudar
  o texto: "Fazer cópia adaptada" (vira material próprio) ou pedir acréscimo.
- `save_material_version` recusa linha de ligação; `materials_kind_payload` só aceita `content` nulo com `global_id`.
- Quem não é admin vê só os próprios pedidos de acréscimo; o admin vê todos e o aviso de pendentes em `/materiais/comum`.
- Sem IA, os botões somem e a biblioteca comum continua legível.

## Dados

Migration `20261224140000_ai_materials_questions.sql`: `global_materials` (todos leem, só o servidor escreve; chave
única matéria + `topic_key`), `global_material_requests` (pessoa insere os próprios com `status` pendente; decide o
servidor) e `materials.global_id` (único por dono).

## Arquivos

`src/lib/materials/global.ts`, `ai.ts`, `generate.ts` (puro), `append-only.ts`; `src/app/(app)/materiais/actions.ts`
(`improveWithAi`, `materialFromSourceWithAi`, `markGlobalReviewed`), `materiais/[id]/material-ai.tsx`,
`materiais/comum/` (páginas e `actions.ts`: `addGlobalToLibrary`, `decideGlobalRequest`).

## Testes

`src/lib/materials/generate.test.ts`, `append-only.test.ts`; `tests/integration/rls-global-materials.test.ts` (todos
leem, ninguém escreve, ligação privada e sem texto próprio, pedido só em nome próprio e sem autoaprovação);
`scripts/smoke-ai.mjs` (gerar material em "Preparar com IA" e aceitar).
