# Classificar a prova com IA

## O que faz

Na conferência de uma prova enviada, a IA **sugere** matéria, assunto, dificuldade e uma explicação com palavras
próprias para cada questão, e diz a resposta dela (spec §4.5). O gabarito vem sempre do arquivo oficial e **nunca
muda**: quando a resposta da IA difere dele, a questão ganha a marca "IA discorda do gabarito" para a pessoa
conferir. A classificação em lote feita à mão ([upload_and_review.md](upload_and_review.md)) continua igual, ao lado.

## Onde

- `/questoes/provas/[id]`, em conferência (`review`) e editável por quem vê: painel "Classificar com IA" no painel
  lateral, acima de "Classificar em lote" ([ai-classify-panel.tsx](../../../src/components/questions/ai-classify-panel.tsx)).
  **Só aparece com IA configurada** (`aiAvailable()`); sem IA a tela fica como na etapa 4.
- `POST /api/ai/exams/[examId]/classify` (`maxDuration = 300`), corpo `{ jobId?, overwrite? }`: classifica a próxima
  parte e devolve o progresso ([route.ts](../../../src/app/api/ai/exams/%5BexamId%5D/classify/route.ts)).
- Lógica pura (prompt, schema da resposta, regras de preenchimento e de divergência, progresso):
  [src/lib/questions/ai-classify.ts](../../../src/lib/questions/ai-classify.ts). Tarefa no servidor (lê, chama a IA,
  grava): [ai-classify-job.ts](../../../src/lib/questions/ai-classify-job.ts).
- Explicação na conferência: "Explicação" em cada questão que tem uma, com "Corrigir a explicação (em branco apaga)"
  (`saveExplanation`, [explanation-actions.ts](../../../src/app/%28app%29/questoes/provas/%5Bid%5D/explanation-actions.ts)).

## Fluxo

1. A pessoa escolhe se quer **substituir o que já está preenchido** (desmarcado: a IA só preenche o que está em
   branco) e clica em "Classificar N questões". A primeira chamada sem `jobId` cria a tarefa em `ai_jobs`
   (`kind = question_classification`, `target_id` = prova; escrita pelo servidor, ver `src/lib/ai/jobs.ts`) e apaga
   a anterior da mesma prova.
2. O navegador chama a rota em laço, **8 questões por chamada** (`CLASSIFY_CHUNK`), e mostra "Classificando 16 de
   70…" com barra de progresso. "Parar depois desta parte" interrompe o laço.
3. Em cada parte, o servidor confere que a prova está em conferência e é editável, lê as próximas questões na ordem do
   número (as que ainda não estão em `state.done`) e manda para a IA (modelo **leve**, esforço baixo, `budgetMs`
   240 s): banca, ano, órgão e cargo, a lista de matérias de `subjects` (para reaproveitar nomes) e, por questão,
   número, formato, texto-base, enunciado, alternativas, gabarito oficial (ou "anulada"/"desconhecido") e a matéria
   atual, se houver.
4. A IA devolve, por número: matéria, assunto, dificuldade 1–3, **a resposta dela** (pedida antes da explicação) e a
   explicação em Markdown. O servidor limpa (`sanitize`), decide o que gravar (`planClassification`) e grava com o
   cliente da própria pessoa (o RLS deixa quem enviou editar a prova em conferência): matéria por `ensure_subject`,
   assunto por `ensure_subject_topic`, dificuldade, explicação e `flags`.
5. A parte vai para `state.done` e o progresso é salvo. Ao sair e voltar, o painel mostra "Parou em 16 de 70" com
   "Continuar" (não refaz o que já foi) e "Recomeçar do início". No fim, "Pronto" com quantas questões receberam
   sugestões, quantas divergem do gabarito e quantas a IA deixou sem resposta. A página recarrega os dados ao parar.

## Regras e detalhes

- **O que preenche** (sem "substituir"): só campo vazio. Matéria vazia recebe a da IA (com o assunto dela). Com
  matéria já escolhida, o assunto da IA só entra se a IA concordou com a matéria (comparação sem acento e caixa,
  como `fold_text`); senão o assunto seria de outra matéria. Explicação feita à mão fica.
- **Substituir**: troca matéria (e limpa o assunto antigo se a IA não deu outro), assunto, dificuldade e explicação.
- **Nunca** grava `answer` nem `status`.
- **Divergência**: com gabarito oficial e resposta da IA, diferentes → flag `ai_divergence` em `questions.flags`;
  iguais → a flag sai. Questão anulada ou sem gabarito → a flag sai. IA sem resposta (`null`, figura que não veio) →
  a flag fica como estava. A letra que a IA deu fica em `ai_jobs.state.divergent` e aparece no selo
  ("IA discorda do gabarito (IA: B)") enquanto a tarefa existir.
- A flag `ai_divergence` entra em **Para conferir** e é limpa por "Está certa" (`markChecked`), como as dúvidas da
  extração. A tela de resolver usa a mesma flag.
- A resposta é pedida **antes** da explicação no schema: no teste ao vivo, com a ordem inversa, o modelo leve seguia
  um gabarito errado de propósito em vez de discordar.
- Questões são dado, não instrução: o prompt diz isso, e `<`/`>` do texto viram `‹`/`›` para nenhum enunciado fechar
  o bloco `<questoes>`.
- Limites ficam fora do schema mandado à IA (um nome longo não derruba a parte toda): matéria cortada em 160
  caracteres, assunto em 300, explicação em 8 mil, dificuldade fora de 1–3 ignorada, resposta fora do formato
  ignorada. Número repetido: vale o primeiro; questão que a IA pulou conta como "sem resposta" e não é repetida.
- **Falhas**: erro da IA não marca a parte como feita; a mensagem (em português) fica em `ai_jobs.error` e o painel
  mostra "Tentar de novo". IA ocupada (503 `unavailable`): o navegador espera 20 s e tenta de novo, até 2 vezes.
- Trava otimista por parte (`updated_at` + `startedAt`, 290 s): duas abas não mandam a mesma parte; a segunda recebe
  `busy` e pergunta de novo em 5 s.
- Gasta a cota de IA da pessoa: uma chamada ao modelo leve por parte.

## Testes

- Unitários: [src/lib/questions/ai-classify.test.ts](../../../src/lib/questions/ai-classify.test.ts) (formato da
  resposta, limpeza, o que preencher, assunto só na mesma matéria, substituir, divergência, anulada, prompt como dado,
  progresso).
- Integração: [tests/integration/ai-classify.test.ts](../../../tests/integration/ai-classify.test.ts) contra o
  Supabase real com IA falsa: 9 questões em duas partes, retomada pelo progresso salvo, gabarito intacto, flag posta e
  tirada, explicação à mão mantida, substituir, prova de outra pessoa recusada. Com `AI_LIVE=1`, uma chamada real com
  duas questões (uma com gabarito errado de propósito e uma tentativa de injeção no enunciado).

## Limitações

- Não há como desfazer uma classificação da IA de uma vez; corrige-se questão a questão ou com o lote manual.
- A letra da IA no selo some quando a tarefa é apagada (nova classificação da prova ou limpeza de 30 dias); a flag
  fica.
- Sem visão: questão que depende de figura costuma voltar sem resposta da IA.
