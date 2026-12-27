# Enviar prova e conferir

## O que faz

Quem tem uma prova anterior em PDF envia o caderno e o gabarito oficial; o servidor extrai as questões **por código**
([extraction.md](extraction.md)) e abre a **conferência**, onde a pessoa corrige o que a extração achou duvidoso,
classifica em lote e publica. Só depois de publicada a prova entra no banco para todos (spec §4.5).

## Onde

| Rota | O que mostra |
|---|---|
| `/questoes/provas` | provas em conferência (as minhas) e provas no banco |
| `/questoes/provas/nova` | envio: caderno (obrigatório), gabarito (opcional), banca, ano, órgão, cargo, link oficial. Aceita tudo isso preenchido pela URL (`banca`, `ano`, `orgao`, `cargo`, `link`, e `caderno`/`gabarito` com os PDFs que o servidor já baixou para a pasta da pessoa), vindo das provas anteriores do concurso ([prior_search.md](prior_search.md)) |
| `/questoes/provas/[id]` | conferência, se a prova está em `review` e é minha (ou sou admin); senão, resumo com "Resolver as questões desta prova" e os controles de admin |

Actions em [src/app/(app)/questoes/provas/actions.ts](../../../src/app/%28app%29/questoes/provas/actions.ts);
gravação da extração em [src/lib/questions/import.ts](../../../src/lib/questions/import.ts).

## Fluxo

1. Os PDFs vão do navegador direto para o bucket `provas` (`<meu id>/<uuid>.pdf`, componente `PdfUpload`), ou já
   chegam lá pela importação de PDF público, no mesmo caminho; aí aparecem como "baixado do link", com "Trocar PDF".
2. `uploadExam` baixa o caderno do Storage e calcula o **SHA-256**. Arquivo já enviado não é processado de novo:
   abre a prova que existe (`?aviso=prova-repetida`) e apaga a cópia; se outra pessoa ainda está conferindo a mesma
   prova, avisa.
3. Extrai as questões (`readBooklet`). Nenhuma questão → erro no campo: PDF só de imagem (pede a versão com texto)
   ou arquivo que não é caderno.
4. Lê o gabarito (`readAnswerKey`) e escolhe a parte certa (`matchSection`), pelo nome do arquivo e pelo cabeçalho
   da capa.
5. Grava `prior_exams` (status `review`), os textos-base (`question_contexts`) e as questões, com gabarito e
   situação (letra; `annulled` quando o gabarito anula; flag `answer` quando falta). O título de seção da FGV vira a
   matéria (`ensure_subject`), menos títulos genéricos ("Conhecimentos Específicos"); no Cebraspe fica sem matéria.
   Se a gravação falha, a prova é apagada.
6. Conferência:
   - filtros **Todas / Para conferir / Sem gabarito / Sem matéria**, com contagem;
   - cada questão aparece **só para leitura**: gabarito, matéria, assunto, dificuldade, o motivo da dúvida, o
     **recorte da página** quando há figura ou formatação, as alternativas, "Está certa" (limpa a dúvida) e
     "**Editar**", que só ao clicar monta o formulário de correção (enunciado, alternativas, gabarito, situação e
     motivo; o botão vira "Fechar"). O primeiro item de cada texto-base tem "Corrigir o texto-base", também montado
     ao clicar;
   - **Classificar em lote**: as caixas de seleção ao lado de cada questão pertencem ao formulário lateral (atributo
     `form`), com "Marcar todas", "Só as sem matéria" e "Desmarcar"; matéria (com sugestões das existentes), assunto
     e dificuldade (`classifyQuestions`). Na conferência a action devolve as questões classificadas (matéria,
     assunto e dificuldade como ficaram) e a lista se atualiza **sem renderizar a página de novo**: etiquetas,
     contagem e filtro "Sem matéria" e a marca usada por "Só as sem matéria" (`conference-list.tsx`). Qualquer render
     novo do servidor (outro filtro, Classificar com IA, questão salva) traz os dados frescos e descarta essa cópia;
   - **Classificar com IA** (só com IA configurada): sugere matéria, assunto, dificuldade e explicação em partes de 8,
     com progresso, e marca "IA discorda do gabarito" (flag `ai_divergence`, entra em "Para conferir") sem trocar a
     resposta. Ver [ai_classification.md](ai_classification.md);
   - **Explicação**: questão com explicação mostra o texto e, em "Corrigir a explicação" (montado ao clicar),
     permite corrigir ou apagar (`saveExplanation`);
   - **Parte do gabarito**: quando o arquivo traz várias provas (cargos, tipos), mostra qual foi usada e permite
     trocar (`chooseAnswerKeySection` reaplica as respostas). Carrega depois da lista, porque relê o PDF;
   - **Publicar**: bloqueado enquanto houver questão sem gabarito (informe a resposta ou marque como anulada).
     Depois de publicada, quem enviou não edita mais;
   - **Descartar** (com confirmação): apaga a prova, as questões e os arquivos.

## Regras e detalhes

- O texto extraído é gravado com o Markdown **escapado** (`escapeMarkdown`): "R$ 7,00" não vira fórmula, "*" não
  vira ênfase, "1." no início da linha não vira lista. Os formulários de correção mostram o texto como está na prova
  (`unescapeMarkdown`) e escapam de novo ao salvar. Questão cadastrada à mão, ao contrário, é Markdown de verdade.
- O recorte (`FigureCrop`) é desenhado no navegador com o pdf.js do `unpdf`, a partir de um link assinado de 1 hora,
  só quando a questão aparece na tela; um mesmo PDF é baixado uma vez por página.
- O painel lateral fica fixo no computador e rola sozinho quando é mais alto que a tela.
- Formulários de correção só existem depois do clique (`OnDemand`): uma prova de 70 questões renderizava 70
  formulários (cerca de 2 s em produção). Ids dos campos vêm de `useId()`, porque vários podem estar abertos.
- Views, dúvidas e a cópia da classificação no navegador: [src/lib/questions/conference.ts](../../../src/lib/questions/conference.ts)
  (puro); componentes da lista: [src/components/questions/conference-list.tsx](../../../src/components/questions/conference-list.tsx).
- Admin, na prova publicada: ocultar/mostrar a prova; ocultar/mostrar todas as originais da banca
  (`setHidden`, com o cliente admin). Ninguém perde histórico de respostas.

## Testes

- `scripts/smoke.mjs` (pula se os PDFs não estiverem em `.fixtures/provas/`): envia o caderno e o gabarito reais da
  FGV, confere "Gabarito: D" na questão 1, a parte "Economia - TIPO 1" escolhida, o recorte desenhado, classifica uma
  questão (a etiqueta "Economia" aparece sem recarregar), confere que o formulário da questão 1 só existe depois de
  "Editar" e descarta a prova.
- `src/lib/questions/conference.test.ts`: filtros da conferência e a classificação aplicada na lista (troca só as
  questões da página, contagem de sem matéria).
- `tests/integration/rls-questions.test.ts`: prova em conferência privada, PDF publicado protegido, publicação.

## Limitações

- A lista em si (70 questões com recorte de página e Markdown) continua toda renderizada no servidor; sem
  paginação. Salvar uma questão, o texto-base ou a explicação ainda renderiza a página de novo.
- Matéria nova criada no lote só entra nas sugestões do campo "Matéria" no próximo carregamento.
- PDF só de imagem não é lido (OCR pendente).
