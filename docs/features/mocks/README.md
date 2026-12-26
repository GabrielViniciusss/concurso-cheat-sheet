# Simulados

## O que cobre

Spec §4.6, etapa 6: provas no formato do edital do concurso, com cronômetro que continua certo se a página fechar,
respostas salvas na hora, gabarito só ao finalizar e nota por bloco (peso, desconto por erro, mínimos). Três tipos:

- **do banco, pelas regras** (`bank`): questões do banco distribuídas pelos blocos das regras do cargo e, dentro de
  cada bloco, pelas matérias do edital na incidência da banca;
- **prova anterior** (`prior`): as questões de uma prova publicada, na ordem;
- **folha de respostas** (`sheet`): o PDF ao lado de uma folha de marcar, para o caderno de uma prova do banco
  (`prior_exam_id`) ou para um PDF da própria pessoa (`sheet_path`), com gabarito digitado agora ou depois.

Tudo é privado de cada pessoa e funciona sem IA. Durante a prova não há gabarito, explicação, "Perguntar à IA" nem
fórum; depois de finalizar, cada questão do banco abre na página dela (`/questoes/[id]`), onde estão a explicação e
a dúvida com a IA.

| Fluxo | Página |
|---|---|
| Montar um simulado do banco pelas regras (tamanho, matérias por bloco, falta de questões) | [bank_mock.md](bank_mock.md) |
| Prova anterior como simulado (questões na tela ou folha ao lado do caderno) | [prior_exam_mock.md](prior_exam_mock.md) |
| Prova em PDF próprio com folha de respostas e gabarito digitado | [answer_sheet.md](answer_sheet.md) |
| Modo prova: cronômetro, navegação, marcações, salvar, finalizar | [exam_mode.md](exam_mode.md) |
| Resultado por bloco, questão a questão, lista com os erros, gabarito depois | [result.md](result.md) |

## Rotas

| Rota | O que é |
|---|---|
| `/concursos/[id]/simulados` | histórico do concurso: data, título, nota/máximo, atingiu ou não o mínimo, em andamento; "Novo simulado" |
| `/concursos/[id]/simulados/novo` | criação; `?modo=prova` (prova anterior) e `?modo=pdf` (prova em PDF); padrão: do banco |
| `/concursos/[id]/simulados/[mockId]` | uma página, três estados: antes de começar, modo prova, resultado (`?faltaram=3,0,5` mostra a falta de questões por bloco logo após criar) |
| `/questoes/provas/[id]` | prova publicada: seção "Fazer como simulado" |

A entrada no menu do concurso é feita na navegação (fora desta área).

## Dados

Migration `supabase/migrations/20261225100000_mock_exams_and_essays.sql`.

- `mock_exams`: `user_exam_id`, `kind`, `title`, `prior_exam_id`, `sheet_path` (bucket privado `simulados`, em
  `<id do dono>/…`; o gatilho `paths_in_own_folder` recusa outra pasta), `sheet_format`, `sheet_key` (gabarito digitado por posição: A–E, C/E, X = anulada, `''` =
  desconhecido), `rules` (`MockRules`: blocos com nome, peso, desconto, mínimo e formato; `minTotal`),
  `duration_minutes` (nulo = sem cronômetro), `started_at`, `deadline_at`, `finished_at`. A pessoa grava só
  `title` e `sheet_key` depois de criar.
- `mock_exam_items`: `position` (1…500, em ordem bloco a bloco), `block` (índice em `rules.blocks`), `question_id`
  (nulo na folha de respostas), `choice`, `marked`; `answer`, `annulled` e `correct` só a correção grava. Itens
  entram só antes de começar; `choice` e `marked` mudam só com o simulado aberto (até o prazo + 30 s).
- `start_mock_exam(id)`: grava início e prazo (idempotente). `finish_mock_exam(id)`: corrige (questão do banco,
  questão da prova anterior pelo número ou gabarito digitado) e **grava as respostas das questões do banco em
  `question_answers`** (contam no histórico, no caderno de erros e no ranking como primeira tentativa). Mudar
  `sheet_key` depois de finalizar corrige de novo (trigger).
- Bucket `simulados` está em `PRIVATE_BUCKETS` (exclusão de conta) e na limpeza de órfãos (`orphan_uploads`).

## Regras que valem para todos

- **Nota** (`scoreMock` em `src/lib/mocks/score.ts`): certa soma o peso do bloco; errada tira `desconto × peso`
  (Cebraspe: desconto 1, "um errado anula um certo"); em branco não soma; **anulada vale ponto para todos**; sem
  gabarito conhecido fica fora da nota e é avisada. "Atingiu o mínimo" exige todos os mínimos de bloco e o do total;
  sem nenhum mínimo, não há selo.
- **O gabarito não chega à página antes de finalizar**: as questões vêm de `getQuestions(ids, { withKey: false })`,
  o texto é renderizado no servidor e só vão ao navegador enunciado, alternativas e o estado de cada item. A
  observação de status (que denunciaria uma anulada) também fica de fora.
- **Cronômetro**: o prazo é do banco (`deadline_at`); a página manda a hora do servidor e o navegador corrige a
  diferença do relógio do aparelho. No fim do tempo o navegador finaliza; se a página estava fechada, ela finaliza
  ao abrir.

## Arquivos

- `src/lib/mocks/`: `score.ts` (nota, regras, `allocate`, `parseKey`), `build.ts` (puro: matérias por bloco,
  tamanhos, escolha das questões, regras escaladas), `create.ts` (servidor: `createBankMock`, `createPriorMock`,
  `createSheetMock`, `editalDisciplines`), `queries.ts` (lista, simulado com itens, URL do PDF), `model.ts`
  (rótulos, estado, relógio), `schemas.ts` (formulários).
- `src/app/(app)/concursos/[id]/simulados/`: páginas e `actions.ts` (criar, começar, salvar resposta e marcação,
  finalizar, gabarito, lista com os erros, excluir).
- `src/components/mocks/`: `new-mock-forms.tsx`, `use-mock-session.ts`, `mock-runner.tsx`, `answer-sheet.tsx`,
  `exam-chrome.tsx` (cronômetro, navegador, finalizar), `pdf-pages.tsx`, `mock-result.tsx`, `key-form.tsx`,
  `prior-mock-section.tsx`.

### Para a ferramenta do chat

```ts
// src/lib/mocks/create.ts (server-only; usa o cliente Supabase da sessão atual, então o RLS vale)
createBankMock(userId: string, userExamId: string, options?: BankMockOptions): Promise<CreateMockResult>
type BankMockOptions = {
  title?: string;
  size?: { kind: "full" } | { kind: "reduced"; questions: number }; // padrão: completo
  durationMinutes?: number | null; // undefined: tempo do edital proporcional; null: sem cronômetro
  disciplines?: string[][];        // matérias do edital por bloco; padrão: casadas pelo nome (um bloco: todas)
  custom?: { questions: number; format: "multiple_choice" | "true_false"; penalty: number }; // concurso sem blocos
};
type CreateMockResult = { id: string; shortages: { block: number; name: string; missing: number }[] } | { error: string };
```

O link do simulado é `/concursos/<userExamId>/simulados/<id>`. Criar um simulado não é escrita em dado do concurso
que precise de proposta: ele só aparece no histórico e nada muda até a pessoa começar.

## Testes

- `src/lib/mocks/score.test.ts`: nota, anuladas, sem gabarito, mínimos, `allocate`, `parseKey`.
- `src/lib/mocks/build.test.ts`: matérias por bloco pelo nome, divisão do tamanho reduzido, tempo e mínimos
  escalados, peso pela incidência ou pelos tópicos, preferência (banca, não resolvidas), sem repetir, falta por bloco,
  ordem da prova, estado e gabarito em texto.
- `tests/integration/rls-mocks-essays.test.ts`: privacidade, respostas só com a prova aberta, correção no
  `finish`, folha com gabarito digitado e nova correção.
- `tests/integration/mocks-build.test.ts`: `createBankMock` só com questões válidas, visíveis e legíveis, do formato
  e das matérias de cada bloco, sem repetir e deixando as já resolvidas para depois; tamanho reduzido; falta de
  questões; concurso alheio; prova anterior (questões e folha, corrigida pelo número); folha com PDF próprio.

## Limitações

- A pessoa pode abrir uma questão do simulado em outra aba, pelo banco, e respondê-la lá (o gabarito aparece). O
  simulado não impede; só não mostra nada na própria tela.
- Na folha de uma prova do banco, números sem questão extraída ficam "sem gabarito" (o gabarito digitado só vale para
  PDF próprio).
- No celular o PDF é desenhado página a página no navegador (sem busca nem seleção de texto); "Abrir PDF" abre no
  leitor do aparelho.
- Simulado a partir de um filtro do banco ainda não existe (só pelas regras, prova anterior ou PDF).
