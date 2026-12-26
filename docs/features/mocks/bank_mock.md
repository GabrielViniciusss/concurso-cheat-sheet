# Simulado do banco, pelas regras

## O que faz

Monta uma prova com questões do banco no formato do edital do concurso: os blocos das regras do cargo (questões,
formato, peso, desconto, mínimo), o tempo e o mínimo total, distribuindo as questões de cada bloco pelas matérias do
edital como a banca costuma cobrar (spec §4.6).

## Onde

`/concursos/[id]/simulados/novo` (modo padrão), `BankMockForm` em `src/components/mocks/new-mock-forms.tsx`,
`createBankMockAction` → `createBankMock` (`src/lib/mocks/create.ts`), lógica pura em `src/lib/mocks/build.ts`.

## Fluxo

1. **Tamanho**: completo (as contagens das regras e `durationMinutes`) ou reduzido (a pessoa diz o total; cada bloco
   recebe sua parte por maior resto sobre as contagens das regras — `blockCounts`).
2. **Matérias de cada bloco**: as regras não nomeiam matérias, então o formulário mostra as disciplinas do edital
   (`edital_topics.discipline`) para marcar em cada bloco. Padrão (`defaultDisciplines`): um bloco → todas; vários →
   as de nome igual ao do bloco ou contido nele, ignorando acento e caixa ("Língua Portuguesa" ↔ "LINGUA
   PORTUGUESA"; "Noções de Informática" ↔ "Informática"); blocos como "Conhecimentos Básicos" começam vazios. Bloco
   com questões sem nenhuma matéria marcada é recusado ("Escolha as matérias do bloco …"). Edital sem conteúdo: o
   bloco usa qualquer matéria.
3. **Cronômetro**: ligado por padrão com o tempo do edital proporcional ao tamanho (`scaledDuration`), editável; ou
   sem cronômetro.
4. **Concurso sem blocos nas regras**: o formulário pede número de questões, formato e "desconto por erro" (marcado
   por padrão em certo/errado), e as matérias; monta um bloco "Prova" com peso 1.
5. Ao enviar, o servidor (com o cliente da própria pessoa, sob RLS):
   - divide as questões do bloco entre as disciplinas marcadas por `allocate`, com peso = **incidência da matéria no
     perfil da banca do concurso** (`bancaProfile`, restrito às matérias do edital) ou, sem perfil para aquelas
     matérias, o número de tópicos de cada disciplina no edital (`disciplineWeights`);
   - busca candidatas: `status = 'valid'`, `hidden = false`, formato do bloco, matéria (`subject_id` das
     disciplinas, preenchido pelo trigger do edital), de prova publicada e não oculta, inédita que a pessoa vê
     (aprovada, ou dela esperando revisão; recusada nunca) ou própria da pessoa;
   - escolhe (`pickBlock`): primeiro da banca do concurso (banca da prova ou banca de estilo da inédita), depois as
     que a pessoa nunca respondeu (`question_answers`), sorteio entre iguais; nunca a mesma questão duas vezes; uma
     disciplina sem questões suficientes é completada com as outras do bloco; o que ainda faltar volta como falta do
     bloco;
   - ordena como uma prova: disciplina por disciplina, depois prova e número (itens de um mesmo texto-base ficam
     juntos);
   - grava `mock_exams` (`kind = 'bank'`) e os itens (bloco, posição contínua bloco a bloco).
6. Abre a página do simulado, ainda sem começar. Se faltou questão, ela mostra "Faltaram N questões de <bloco>"
   (`?faltaram=`).

## Regras e detalhes

- **Regras guardadas** (`mockRulesFor`): blocos com nome, peso, desconto, mínimo e formato, e `minTotal`. Os mínimos
  encolhem na proporção dos pontos que o simulado realmente tem (tamanho reduzido ou falta de questões), para que
  "atingiu o mínimo" signifique a mesma fração da prova.
- Título padrão: "Simulado completo", "Simulado reduzido (N questões)" ou "Simulado de N questões"; a pessoa pode dar
  outro nome.
- Sem nenhuma questão possível: erro pedindo para enviar uma prova anterior ou cadastrar questões.
- Leitura do perfil da banca falhando não impede o simulado (cai para os tópicos).
- Limites de leitura: até 10 mil candidatas por bloco e 20 mil respostas da pessoa.

## Arquivos

`src/lib/mocks/build.ts`, `src/lib/mocks/create.ts`, `src/lib/mocks/schemas.ts`,
`src/app/(app)/concursos/[id]/simulados/novo/page.tsx`, `src/app/(app)/concursos/[id]/simulados/actions.ts`,
`src/components/mocks/new-mock-forms.tsx`.

## Testes

`src/lib/mocks/build.test.ts`; `tests/integration/mocks-build.test.ts` (bloco a bloco, sem repetir, sem anuladas,
ocultas, outro formato, prova em conferência ou questão alheia; reduzido; falta; concurso alheio).
