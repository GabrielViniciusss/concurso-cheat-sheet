# Ler o edital com IA

## O que faz

A pessoa envia o PDF do edital em `/concursos/novo`; a IA lê e **preenche o formulário do concurso** (dados gerais,
cargo escolhido, regras da prova, conteúdo programático), cada valor com a página do edital de onde veio. Nada é
salvo antes de a pessoa conferir e enviar (regra 2). Mesmo edital lido de novo, por qualquer pessoa, vem do cache.

## Onde

- `/concursos/novo`: formulário "Ler o edital com IA" (só com IA configurada) acima do cadastro na mão
  ([start-reading-form.tsx](../../../src/app/%28app%29/concursos/novo/start-reading-form.tsx)).
- `/concursos/novo/edital/[jobId]`: andamento, escolha do cargo e revisão
  ([edital-reading.tsx](../../../src/app/%28app%29/concursos/novo/edital/%5BjobId%5D/edital-reading.tsx)).
- `POST /api/ai/edital/[jobId]` (`maxDuration = 300`): avança uma etapa
  ([route.ts](../../../src/app/api/ai/edital/%5BjobId%5D/route.ts)).
- Actions ([actions.ts](../../../src/app/%28app%29/concursos/novo/edital/actions.ts)): `startReading`, `chooseRole`,
  `joinExistingExam`, `createFromReading`.
- Lógica: [src/lib/ai/tasks/edital.ts](../../../src/lib/ai/tasks/edital.ts), prompts em `edital-prompts.ts`, schemas
  em `edital-schemas.ts`.

## Fluxo

1. O PDF sobe do navegador direto para o bucket `editais` e `startReading` cria uma tarefa em `ai_jobs`
   (`kind = edital_reading`). Antes, o servidor extrai o texto: PDF digitalizado (menos de 200 caracteres por página)
   é recusado com aviso para cadastrar na mão.
2. Se um concurso **público** do catálogo já tem o mesmo arquivo (SHA-256 em `exams.edital_sha256`), a tela oferece
   "Entrar no concurso do catálogo" (spec §2, edital lido uma vez só).
3. A página chama a rota em laço, **uma etapa por chamada**, e mostra o progresso; dá para sair e voltar que a leitura
   continua de onde parou. Se a IA estiver ocupada (503), a página espera 30 s e tenta de novo, até 3 vezes.
   - **Dados gerais e cargos** (`readGeneral`, texto inteiro, até 700 mil caracteres): título, órgão, banca,
     inscrições, data da prova, locais, fases e a lista de cargos com vagas, salário e páginas do conteúdo e das regras.
   - **Escolha do cargo** ("Qual cargo você vai fazer?"); com um só cargo, pula.
   - **Conteúdo e regras do cargo** (`readRole`, só as páginas do cargo e vizinhas): blocos da prova (questões, peso,
     formato, desconto por erro, mínimo), duração, discursiva e matérias com tópicos.
4. Revisão ("Confira antes de criar"): o mesmo formulário do cadastro na mão, preenchido, com "Edital, página N" ao
   lado de cada campo e "Não encontrado no edital: preencha se souber." quando faltou. Fases e locais aparecem como
   informação ("não são salvos"). "Escolher outro cargo" volta à etapa anterior.
5. `createFromReading` valida tudo de novo (mesmos schemas do cadastro na mão), cria concurso (privado, com
   `edital_path`; o `edital_sha256` o servidor grava depois, calculado dos bytes do arquivo), cargo com regras, tópicos e o "meu concurso", apaga a tarefa e leva para
   `/concursos/<id>/edital?aviso=edital-lido`.

## Regras e detalhes

- **Cache** em `edital_readings` (chave: SHA-256 do PDF; só `service_role`): `general` e `roles` (por cargo, chave
  normalizada do nome). A segunda leitura do mesmo PDF não chama a IA.
- **O cache é compartilhado, então só guarda o que veio do próprio arquivo.** Toda gravação usa o SHA dos bytes baixados
  naquela etapa, nunca o `sha` guardado na tarefa: se ele não bate com o arquivo, a etapa falha com "O PDF do edital
  mudou…" e nada é gravado. O PDF precisa estar na pasta de quem chama (`<user id>/…`), e o conteúdo de um cargo só
  entra no cache se a leitura geral daquele arquivo lista o cargo.
- A pessoa só lê e apaga as próprias tarefas: quem insere e altera é o servidor (`src/lib/ai/jobs.ts`), sempre
  filtrando pelo `user_id` de quem chama (migration `20261227110000`). Antes, o `state` era gravável pela API, e dava
  para trocar o `sha` pelo de um edital real e envenenar o cache com um PDF falso.
- Trava otimista por etapa (`updated_at` + `startedAt`, 290 s): duas abas não leem a mesma etapa ao mesmo tempo.
- Modelo pesado com esforço baixo (16 mil / 32 mil tokens de saída); cai para o leve se o pesado não responder.
- O prompt diz que o edital é dado, não instrução, que não se inventa valor e que cada valor leva a página.
- Formato Cebraspe (certo/errado) vira `true_false` nas regras.
- Tarefa largada: a limpeza diária apaga tarefas paradas há 30 dias, e o PDF de uma tarefa recente não conta como
  órfão (`orphan_uploads`, migration `20261224120000`).

## Arquivos

Ver "Onde". Migration `20261224110000_edital_readings.sql` (cache e `exams.edital_sha256`).

## Testes

- `src/lib/ai/tasks/edital.test.ts`: tarefa com SHA diferente do arquivo, cargo fora da leitura geral ou PDF de outra
  pasta não grava nada no cache; leitura normal grava sob o SHA do arquivo.
- `tests/integration/rls-ai.test.ts`: a pessoa não insere nem altera `ai_jobs` pela API (42501), mas lê e apaga.
- `tests/integration/ai-live.test.ts` com `AI_LIVE=1 AI_LIVE_EDITAL=1`: lê o edital da PF 2025 e confere banca,
  cargos, vagas do Agente, matérias e formato.
- `node scripts/smoke-ai.mjs`: envia o PDF, escolhe Agente, confere banca, cargo e links de página e cria o concurso.
- Os dois precisam do PDF em `.fixtures/editais/pf25-edital.pdf` (fora do git), baixado de
  https://cdn.cebraspe.org.br/concursos/PF_25/arquivos/ED_1_PF_25_ABERTURA.PDF (131 páginas).

## Limitações

- Sem OCR: PDF digitalizado é recusado.
- A retificação de um concurso existente reaproveita esta leitura (`startEditalReading(…, { targetId, alsoRoles })`,
  sem a busca no catálogo) e compara o resultado com os dados atuais ([retification.md](retification.md)). Com
  `alsoRoles`, depois do cargo escolhido a fase `role` continua, uma etapa por chamada, lendo cada outro cargo do
  concurso que o PDF traz com o mesmo nome (`wanted`, conteúdo em `extra`, pelo `roleKey`; mesmo cache por SHA). Cota
  esgotada no meio marca os que faltam em `unread` e termina com o que já foi lido.
- Primeira leitura de um edital grande leva de 2 a 5 minutos no Gemini gratuito.
