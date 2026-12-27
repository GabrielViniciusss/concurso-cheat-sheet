# Tela do Radar

## O que faz

Lista os concursos das fontes ligadas, com filtros, prazo de inscrição e os botões: página do concurso, site das
inscrições e baixar edital (quando houver) e **vou fazer esse**.

## Onde

`/radar` ([src/app/(app)/radar/page.tsx](../../../src/app/%28app%29/radar/page.tsx)), item "Radar" do menu geral
(`MAIN_NAV`, também na barra inferior do celular, que fica com Início, Radar, Materiais, Questões e Conta). Cartão em
[src/components/radar/radar-card.tsx](../../../src/components/radar/radar-card.tsx); consultas em
[src/lib/radar/queries.ts](../../../src/lib/radar/queries.ts); filtros em
[src/lib/radar/filter.ts](../../../src/lib/radar/filter.ts).

## Fluxo

1. Filtros por `searchParams` (formulário GET, painel recolhido no celular e fixo ao lado no computador):
   - **Buscar** (`busca`): título, órgão, banca e cargos; **Cargo ou área** (`cargo`): cargos, área e título. Sem
     acento nem caixa, cada palavra precisa aparecer;
   - **Inscrições** (`inscricoes`): "Só abertas" (padrão) ou "Abertas e encerradas" (`todas`);
   - **UF** e **Região**: concursos nacionais aparecem em qualquer UF ou região;
   - **Escolaridade**: inclui os itens que não a informam;
   - **Salário mínimo** (`salario`, em reais): compara com o maior salário do item; sem salário, fica de fora.
2. "Aberto" = fim das inscrições hoje ou depois; sem data, conta como aberto por 60 dias depois da publicação.
   Ordem: o prazo mais próximo primeiro.
3. Paginação de 30 (`pagina`). Com busca por texto, o filtro roda no código sobre até 3.000 itens (o banco não busca
   dentro da lista de cargos); acima disso aparece um aviso.
4. Cartão: fonte, UF/nacional, escolaridade, título, órgão e banca, cargos (até 4, "e mais N"), vagas, salário, período
   de inscrição e o prazo ("Faltam N dias para encerrar", "Inscrições encerram hoje", "Inscrições encerradas", "Prazo
   de inscrição não informado"; destaque a partir de 7 dias), resumo (fora do catálogo). Sem data e com o prazo num
   anexo que o Diário Oficial não traz: "Prazo de inscrição no cronograma (anexo) do edital: confira no Diário Oficial
   ou no site das inscrições". Prazo mudado por um ato posterior: a última mudança abaixo da data ("Inscrições
   prorrogadas no Diário Oficial de 12/01/2027 (antes: até 04/02/2027) · ver o ato"), [sync.md](sync.md).
5. Botões:
   - **Vou fazer esse**:
     - item do catálogo (`exam_id`) → `/radar/entrar/[examId]`: escolhe o cargo (`joinPublicExam`), cria o
       `user_exams` e abre o concurso (`?aviso=concurso-adicionado`); se a pessoa já tem aquele cargo, abre o que
       existe (`concurso-ja-adicionado`). Se já tem o concurso, o botão vira **Abrir meu concurso**;
     - item de outra fonte → `/concursos/novo?radar=<id>`: o cadastro na mão vem preenchido com nome (até 120),
       órgão, banca, link oficial (o link do item) e fim das inscrições; cargo, vagas e salário só quando o item tem um
       cargo. Depois de criar, a pessoa cai no edital, como no cadastro normal ([../exams/manage_exam.md](../exams/manage_exam.md));
   - **Página do concurso** (`page_url`; no DOU, **Ver no Diário Oficial**);
   - **Site das inscrições** (`registration_url`, quando o edital do DOU cita um);
   - **Baixar edital** (`edital_url`; no catálogo, link temporário para o PDF do bucket `editais`).
6. **Filtros salvos** no painel lateral, abaixo dos filtros: salvar o filtro atual com nome e aviso de concurso novo,
   aplicar, ligar/desligar o aviso e apagar ([../notifications/saved_filters.md](../notifications/saved_filters.md)).
   O painel lateral deixou de ser fixo na rolagem (com os filtros salvos ficaria mais alto que a tela).
7. Rodapé: cada fonte ligada com link e "atualizado em …"; para admin, o último erro da fonte. Admin vê ainda o link
   **Pedidos para o catálogo (N aguardando)**.
8. Vazio: explica as fontes (o catálogo cresce quando alguém sugere um concurso; o Diário Oficial aparece quando for
   configurado). Com filtros, "Nenhum concurso com esses filtros" e "Limpar filtros".

## Regras e detalhes

- Itens escondidos (`hidden`) não aparecem nem para o admin nesta tela.
- `maxDuration = 60` por causa da busca na web ([web_search.md](web_search.md)).

## Arquivos

`src/app/(app)/radar/page.tsx`, `src/app/(app)/radar/entrar/[examId]/page.tsx`, `src/app/(app)/radar/actions.ts`
(`joinPublicExam`, filtros salvos), `src/components/radar/radar-card.tsx`, `join-form.tsx`, `saved-filters.tsx`,
`save-filter-form.tsx`, `src/lib/radar/queries.ts`, `filter.ts`;
`src/app/(app)/concursos/novo/page.tsx` (pré-preenchimento).

## Testes

`src/lib/radar/filter.test.ts` (parâmetros, texto sem acento, prazo, cláusulas do banco, filtro salvo). A tela ainda não está no `scripts/smoke.mjs`.
