# Perfil da banca

## O que faz

Mostra, para uma banca (e opcionalmente um cargo ou as matérias de um edital), o que ela cobra e como, calculado
**por código** a partir das questões classificadas das provas publicadas (spec §4.5): matérias e assuntos que mais
caem, formato, tamanho e estilo dos enunciados, com mais peso para as provas recentes. Sempre mostra a base usada
("120 questões de 4 provas, 2023 a 2026") e avisa quando a amostra é pequena. O mesmo cálculo vira um resumo em
texto que orienta as [inéditas](ineditas.md), e a incidência por matéria pesa a escolha das questões dos simulados
do banco.

## Onde

| Rota | O que mostra |
|---|---|
| `/questoes/bancas/[id]` | perfil completo; `?cargo=` recorta por cargo (trecho, sem acento), `?concurso=<id do concurso>` recorta pelas matérias do edital desse concurso |

Links para a página: botão "Perfil da banca X" na aba Questões do concurso (já com `?concurso=`), e link "Perfil
da banca" no topo do banco quando o filtro de banca está ativo ([bank.md](bank.md)).

## Fluxo

1. A página confere a sessão e lê a banca com o cliente de quem abriu (`getBanca`, RLS).
2. A **amostra da banca** vem do cache (`loadBancaSample`, abaixo). Sem cache válido, o servidor lê as questões
   **originais** da banca em provas **publicadas e não ocultas**, de banca **sem originais ocultos**, até 6000, das
   mais recentes no banco, e o texto-base das que têm um (para achar "julgue" e figura no texto-base).
3. Cada questão vira só números (`profileQuestion`: palavras do enunciado e de cada alternativa, comando negativo,
   "julgue", texto-base, figura, matéria e assunto) e a amostra é guardada compacta (`packSample`).
4. `computeProfile(questões, área)` calcula tudo a partir da amostra; o recorte por cargo ou matérias do edital é
   feito aqui, fora do cache. A página só desenha.

## Cache

- **O que fica em cache:** a amostra compacta de cada banca (`BancaSample`: provas, matérias e assuntos uma vez, e
  uma linha de números por questão; nenhum texto de questão). Uma entrada por banca, a mesma para todo mundo.
- **Não depende de quem abriu:** a amostra é lida com o cliente do servidor (`createAdminClient`) e com os filtros
  do que qualquer conta vê pelo RLS (prova publicada e não oculta, questão original não oculta, banca sem originais
  ocultos). Antes, o admin e quem enviou uma prova oculta viam um perfil um pouco diferente; agora todos veem o do
  banco compartilhado. Cargo, `?concurso=` e as matérias do edital de quem abriu ficam fora do cache.
- **Como:** `"use cache: remote"` com `cacheTag("banca-profile:<id da banca>")` e `cacheLife("hours")`
  (Next 16). Remoto porque a página é dinâmica (lê a sessão): um cache em memória por instância quase não acerta na
  Vercel; o remoto usa o cache da plataforma, compartilhado entre instâncias. Sem um handler remoto (local, `next
  start`), cai no cache em memória.
- **Quando expira** (`src/lib/questions/profile-cache.ts`, `revalidateTag(tag, { expire: 0 })`: a próxima leitura
  espera o cálculo novo, sem servir cópia velha):
  - publicar uma prova (`publishExam`);
  - editar questão, texto-base ou classificar em lote numa prova **publicada** (o admin pode; na conferência de
    quem enviou, a prova ainda não está no perfil e nada expira): `saveQuestion`, `saveContext`, `classifyQuestions`;
  - classificação com IA de uma prova publicada (rota `/api/ai/exams/[examId]/classify`);
  - ocultar ou mostrar questão, prova ou todos os originais da banca (`setHidden` do banco, `setQuestionHidden` da
    moderação).
  - Gabarito, explicação e marcas da extração não entram no perfil e não expiram nada.
- **Teto de idade:** `"hours"` (revalida depois de 1 hora, expira em 1 dia) cobre uma escrita que não passe por
  essas ações (mudança direta no banco pelo painel, por exemplo).

## Regras e detalhes

- **Peso por recência:** cada prova perde metade do peso a cada 3 anos (`HALF_LIFE_YEARS`), contados da prova mais
  recente da amostra. Todas as porcentagens e medianas usam esse peso; as contagens ("· 12") são brutas.
- **Amostra pequena:** menos de 50 questões (`SMALL_SAMPLE_QUESTIONS`) **ou** menos de 2 provas
  (`SMALL_SAMPLE_EXAMS`). A página mostra um aviso e o resumo para a IA diz para usar o perfil só como indicação.
- **Incidência:** participação de cada matéria entre as questões **com matéria**; as sem matéria aparecem só como
  "N questões sem matéria ficaram de fora". Dentro de cada matéria, os 5 assuntos mais cobrados (participação na
  matéria). O resumo para a IA lista também os 10 assuntos mais cobrados no geral.
- **Formato:** participação de certo/errado e de múltipla escolha.
- **Tamanho:** mediana ponderada de palavras do enunciado e das alternativas (só múltipla escolha).
- **Estilo:** comando negativo (`NÃO`, `EXCETO`, `INCORRETA`, `ERRADA`, `FALSA` em maiúsculas, ou "exceto" e
  "alternativa incorreta" em qualquer caixa), pede para "julgar" (no enunciado ou no texto-base), parte de um
  texto-base, tem figura ou tabela.
- **Recorte por área:** cargo por trecho do nome (sem acento e caixa) e/ou conjunto de matérias. Com recorte sem
  questões, a página oferece voltar ao perfil completo.
- Sem questões da banca: estado vazio com "Enviar uma prova".

## Arquivos

- [src/lib/questions/profile.ts](../../../src/lib/questions/profile.ts): cálculo puro (`computeProfile`,
  `profileQuestion`, `packSample`/`unpackSample`, `baseLine`, `profileSummary`, marcadores de estilo, pesos e
  limites).
- [src/lib/questions/profile-queries.ts](../../../src/lib/questions/profile-queries.ts): `getBanca`,
  `loadBancaSample` (em cache), `loadBancaQuestions`, `bancaProfile`, `rolesOf`.
- [src/lib/questions/profile-cache.ts](../../../src/lib/questions/profile-cache.ts): tag e funções que expiram o
  cache (`expireBancaProfile`, `expireExamProfile`, `expireProfileOfExam`, `expireProfileOfQuestion`).
- [src/app/(app)/questoes/bancas/[id]/page.tsx](../../../src/app/(app)/questoes/bancas/[id]/page.tsx).

## Testes

- `src/lib/questions/profile.test.ts`: peso por recência, marcadores de estilo, contagem de palavras, participação
  ponderada, formato/tamanho/estilo, recorte por cargo e matérias, amostra pequena, amostra vazia, textos; a amostra
  compacta guarda todas as medidas e nenhum texto.
- `src/lib/questions/profile-cache.test.ts`: a tag expira sem cópia velha, só para prova publicada, e acha a banca
  de uma prova ou de uma questão.
- `tests/integration/ineditas.test.ts`: a amostra em cache lê a prova publicada da banca (com prova, matéria e estilo,
  sem texto) e deixa de fora a prova em conferência e os originais ocultos pelo admin.

## Limitações

- Acima de 6000 questões por banca, a amostra tem só as 6000 inseridas por último.
- Uma escrita direta no banco (fora das ações acima) aparece no perfil em até 1 hora.
- Usado pelas inéditas e pelos simulados do banco (incidência por matéria); ainda não pelo cronograma e pelo desempenho.
