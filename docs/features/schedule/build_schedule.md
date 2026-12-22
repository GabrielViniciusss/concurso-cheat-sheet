# Montar o cronograma

## O que faz

Cria o cronograma do concurso a partir de um período e dos dias de estudo, vazio ou já preenchido com os tópicos do
edital, e guarda as preferências de estudo.

## Onde

`/concursos/[id]/cronograma` (sem cronograma) com `NewScheduleForm`
([schedule-forms.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/cronograma/schedule-forms.tsx)), action
`createSchedule`; preferências em `/concursos/[id]/cronograma/preferencias` (`savePreferences`, `deleteSchedule`).

## Fluxo

1. A pessoa escolhe início (padrão: hoje), fim (padrão: véspera da prova, ou 90 dias), dias da semana em que estuda
   (padrão: segunda a sábado), folgas em datas específicas ("25/12, 1/1"; dia/mês sem ano vale para a próxima
   ocorrência) e observações (pontos fortes, fracos, prioridades; guardadas para a IA da etapa 5).
2. "Como começar": **preencher com os tópicos do edital** (padrão quando há tópicos; escolhe temas por dia, 1 a 3, e
   dias de revisão no fim), **montar com a IA** (só com IA configurada; a IA decide a ordem pelas observações e propõe
   o plano, com simulado semanal opcional; ver [../ai/prepare.md](../ai/prepare.md)) ou **começar vazio**.
3. `skeletonDays` cria uma sessão por dia do período: dias de estudo como Estudo, os outros e as folgas como Folga.
4. Preenchido: `fillFromTopics` distribui os tópicos (ver regras abaixo); blocos, leituras e ligações com tópicos são
   inseridos. Se algo falha, o cronograma é apagado (nada fica pela metade).
5. Vai para a lista do cronograma com o aviso "Cronograma criado". Com a IA, nada é criado ainda: vai para
   `/concursos/[id]/preparar#cronograma` com a proposta para aceitar (a página tem `maxDuration` 300).

## Regras e detalhes

- **Preenchimento pelo edital** (`src/lib/schedule/fill.ts`): matérias se revezam e cada dia pega matérias
  diferentes (repete só quando não sobra outra); tópicos seguem a ordem do edital; se não cabem um por bloco,
  tópicos seguidos da mesma matéria dividem um bloco ("Crase e mais 1", foco com todos); os materiais ligados a cada
  tópico viram leituras, com as seções da ligação somadas; os últimos N dias de estudo viram Revisão; dias que sobram
  ficam vazios. Título do dia = matérias do dia ("Banco de dados · Português").
- Só um cronograma ativo por concurso. Excluir pede digitar EXCLUIR e apaga dias, blocos e marcações de concluído.
- Preferências mudam só os dias criados dali em diante (ao empurrar na reorganização), não refazem os existentes.

## Arquivos

`src/lib/schedule/preferences.ts`, `fill.ts`, `schemas.ts` (`newScheduleSchema`, `preferencesFormSchema`),
`cronograma/actions.ts`, `cronograma/page.tsx`, `cronograma/preferencias/page.tsx`.

## Testes

`schedule.test.ts` (preferências, esqueleto, preenchimento, formulário); smoke "montar cronograma preenchido pelo
edital".
