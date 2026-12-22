# Perfil da banca

## O que faz

Mostra, para uma banca (e opcionalmente um cargo ou as matérias de um edital), o que ela cobra e como, calculado
**por código** a partir das questões classificadas das provas publicadas (spec §4.5): matérias e assuntos que mais
caem, formato, tamanho e estilo dos enunciados, com mais peso para as provas recentes. Sempre mostra a base usada
("120 questões de 4 provas, 2023 a 2026") e avisa quando a amostra é pequena. O mesmo cálculo vira um resumo em
texto que orienta as [inéditas](ineditas.md) (e, nas próximas etapas, simulados, cronograma e desempenho).

## Onde

| Rota | O que mostra |
|---|---|
| `/questoes/bancas/[id]` | perfil completo; `?cargo=` recorta por cargo (trecho, sem acento), `?concurso=<id do concurso>` recorta pelas matérias do edital desse concurso |

Links para a página: botão "Perfil da banca X" na aba Questões do concurso (já com `?concurso=`), e link "Perfil
da banca" no topo do banco quando o filtro de banca está ativo ([bank.md](bank.md)).

## Fluxo

1. A página lê as questões **originais** da banca em provas **publicadas e não ocultas** (RLS e filtros
   explícitos: a prova em conferência de quem abriu não entra), até 6000, das mais recentes no banco.
2. Lê o texto-base das que têm um (para achar "julgue" e figura no texto-base).
3. `computeProfile(questões, área)` calcula tudo; a página só desenha.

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
  `baseLine`, `profileSummary`, marcadores de estilo, pesos e limites).
- [src/lib/questions/profile-queries.ts](../../../src/lib/questions/profile-queries.ts): `getBanca`,
  `loadBancaQuestions`, `bancaProfile`, `rolesOf`.
- [src/app/(app)/questoes/bancas/[id]/page.tsx](../../../src/app/(app)/questoes/bancas/[id]/page.tsx).

## Testes

- `src/lib/questions/profile.test.ts`: peso por recência, marcadores de estilo, contagem de palavras, participação
  ponderada, formato/tamanho/estilo, recorte por cargo e matérias, amostra pequena, amostra vazia, textos.
- `tests/integration/ineditas.test.ts`: a consulta do perfil (provas publicadas da banca com prova, matéria e
  assunto) roda com o RLS de outra conta.

## Limitações

- O perfil é recalculado a cada abertura (sem cache); acima de 6000 questões por banca, lê só as 6000 inseridas por
  último.
- Ainda não é usado por simulados, cronograma e desempenho (etapas seguintes); hoje só pelas inéditas.
