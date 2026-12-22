# Preparar com IA

## O que faz

O caminho principal depois de ler o edital: a IA escreve os materiais que faltam para os tópicos e monta o cronograma
a partir deles. Tudo chega como proposta; nada entra antes de a pessoa aceitar.

## Onde

`/concursos/[id]/preparar` ([page.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/preparar/page.tsx)), no menu do
concurso ("Preparar com IA", e em "Mais" no celular). Links também no aviso "edital lido" e no "Hoje" sem cronograma.

## Fluxo

1. **Materiais:** os tópicos sem material e sem proposta pendente aparecem por matéria, com "Gerar N materiais". O
   navegador chama `generateTopicMaterial` um tópico por vez (cada chamada é uma action com `maxDuration` 300) e mostra
   "Matéria: 3 de 12", barra e "Parar depois deste". Cada tópico vira uma proposta `material_global`
   ([../materials/ai_materials.md](../materials/ai_materials.md)); o que já existe na biblioteca comum vem na hora.
   Erro para o laço e mantém o que ficou pronto. "Aceitar todos" aceita as propostas de material pendentes.
2. **Cronograma:** sem cronograma, o botão leva ao formulário de criar cronograma com a opção "Montar com a IA"
   ([../schedule/build_schedule.md](../schedule/build_schedule.md)). A proposta volta para esta página (`#cronograma`).
   Com cronograma, a página oferece o chat para pedir mudanças.

## Regras e detalhes

- **Montar com a IA** (`proposeAiSchedule` em [ai-schedule.ts](../../../src/lib/schedule/ai-schedule.ts)): uma chamada ao
  modelo pesado recebe o contexto do concurso, o período, as observações da pessoa e os tópicos numerados, e devolve
  só a ordem, os tópicos que merecem dois blocos, os que ficam de fora, uma linha de foco e a explicação. O código
  ([ai-plan.ts](../../../src/lib/schedule/ai-plan.ts)) põe isso no calendário com `fillFromTopics`: folgas mantidas,
  1 a 3 blocos, revisão no fim, leituras com as seções ligadas e, se pedido, um simulado por semana no último dia de
  estudo das semanas com 3 ou mais dias (nunca na semana em que começa a revisão), com treino de discursiva se o cargo
  tem discursiva. Número inválido da IA é ignorado; tópico que ela esqueceu entra no fim.
- A proposta é `schedule_days` (a mesma do chat): aceitar cria o cronograma; recusar não muda nada.
- A página mostra as propostas pendentes e as decididas na última hora (para o "Aceita · Abrir" não sumir ao recarregar);
  "Aceitar todos" aparece com mais de uma pendente.
- Sem IA, a página explica o caminho manual.

## Arquivos

`concursos/[id]/preparar/` (`page.tsx`, `actions.ts`: `generateTopicMaterial`, `acceptAllMaterials`;
`generate-materials.tsx`), `src/lib/schedule/ai-plan.ts`, `ai-schedule.ts`, `cronograma/actions.ts` (`fill = "ai"`).

## Testes

`src/lib/schedule/ai-plan.test.ts` (ordem, dobrar, excluir, folgas, simulados, revisão, leituras);
`scripts/smoke-ai.mjs` (gera um material e monta o cronograma com a IA).
