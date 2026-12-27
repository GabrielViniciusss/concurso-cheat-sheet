# Publicar concurso pelo admin e cópias do mesmo concurso

## O que faz

Quando duas pessoas cadastram o mesmo concurso (mesmo edital do TJPB, por exemplo), cada uma fica com uma cópia
privada ([decisão 0006](../../decisions/0006-concurso-manual-privado.md)), sem fórum em comum e sem o aviso de
retificação. Este fluxo ([decisão 0013](../../decisions/0013-concurso-duplicado-e-catalogo.md)):

- mostra ao admin os concursos privados de todas as contas, agrupando os que parecem ser o mesmo;
- deixa o admin **publicar** um deles sem esperar o pedido de quem criou;
- deixa o admin **avisar** quem tem uma cópia de um concurso que já está no catálogo;
- mostra a quem tem a cópia que o concurso está no catálogo, com **Entrar no do catálogo**.

Nada é juntado, movido ou apagado sozinho.

## Onde

- Admin: `/admin/concursos` ([page.tsx](../../../src/app/%28app%29/admin/concursos/page.tsx)), com link na seção
  "Administração" de `/conta`. Abas `?aba=duplicados` (padrão) e `?aba=todos`. 404 para quem não é admin.
- Actions `publishPrivateExam` e `notifyCatalogDuplicate` em
  [actions.ts](../../../src/app/%28app%29/admin/concursos/actions.ts); botões em `exam-actions.tsx`.
- Quem tem a cópia: linha no cabeçalho do concurso ([exam-header.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/exam-header.tsx))
  e seção `#catalogo` em `/concursos/[id]/sobre`
  ([src/components/radar/catalog-match.tsx](../../../src/components/radar/catalog-match.tsx)).
- Lógica: [src/lib/exams/catalog.ts](../../../src/lib/exams/catalog.ts) (`publishExam`, `catalogMatches`) e
  [src/lib/exams/duplicates.ts](../../../src/lib/exams/duplicates.ts) (agrupamento, puro).

## Fluxo

1. **Duplicado provável**: mesmo arquivo de edital (`edital_sha256`, que só o servidor grava a partir dos bytes do PDF) ou mesma chave `exam_match_key(título, órgão)`
   (minúsculas, sem acentos, espaços colapsados; órgão vazio conta como vazio). Duas cópias ligadas por uma terceira
   ficam no mesmo grupo.
2. Admin abre `/admin/concursos`. A aba "Prováveis duplicados" mostra os grupos com mais de uma cópia ou com um
   concurso público parecido; "Todos os privados" mostra todos (até 1000, os mais novos primeiro). Cada grupo diz o
   motivo ("Mesmo edital em PDF", "Mesmo nome e órgão") e, se houver, o concurso do catálogo (com "mesmo edital" ou
   "mesmo nome e órgão"). Cada cópia: título, órgão, banca, nº de cargos, nº de pessoas nela, se tem edital em PDF,
   quem cadastrou (**nome de exibição**, nunca o e-mail), quando, e o pedido para o catálogo pendente, se houver.
3. **Publicar** (pede confirmação; se o catálogo já tem um parecido, a confirmação avisa): `exams.is_public = true`
   pelo cliente de serviço, aprova o pedido pendente com a nota "Publicado pela administração." (o gatilho avisa quem
   pediu, `catalog_decision`) e roda a sincronização do catálogo do Radar. É o mesmo `publishExam` da aprovação em
   `/radar/pedidos`.
4. **Avisar para entrar no do catálogo** (só em cópia com concurso do catálogo parecido e com quem cadastrou ainda
   existente): confere de novo que a cópia é privada e que `catalog_matches` inclui aquele concurso, e manda o aviso
   `catalog_duplicate` a quem criou a cópia, com o link `/radar/entrar/<concurso do catálogo>`. Chave de dedupe
   `catalog_duplicate:<cópia>:<catálogo>`: clicar de novo responde "Já avisado em …" e não manda outro. Depois de
   avisado, a linha mostra "Avisado em …" no lugar do botão.
5. Quem tem a cópia vê no cabeçalho do concurso "Este concurso já está no catálogo do site." (ou "Parece que…",
   quando a coincidência é só de nome) com **Ver como entrar** e **Dispensar**. A linha some quando a pessoa a
   dispensa (fica em `user_exams.catalog_hint_dismissed` o concurso do catálogo dispensado; outro concurso parecido
   que apareça depois mostra a linha de novo) ou quando ela já entrou num dos concursos do catálogo parecidos.
   **Ver como entrar** leva à seção em "Sobre o concurso", que fica sempre: o concurso
   do catálogo, o motivo, **Entrar no do catálogo** (a página "vou fazer esse", escolhendo o cargo) ou **Abrir o do
   catálogo** se já entrou, e o que acontece:
   - a cópia continua até a pessoa excluí-la (em "Editar concurso");
   - o progresso não passa: cronograma e ligações de materiais aos tópicos ficam na cópia; os materiais continuam na
     biblioteca e as respostas às questões valem nos dois, porque são por questão.

## Regras e detalhes

- `is_public` não tem permissão de coluna para contas logadas, nem para admin: as actions conferem `isAdmin` e só
  então usam o cliente de serviço. O pedido pendente é aprovado pelo cliente do admin, com o RLS.
- `catalog_matches(exam)` é `security invoker`: só devolve algo para quem lê a cópia (quem criou ou admin); os
  públicos qualquer conta lê. Até 5, primeiro os de mesmo edital.
- `admin_private_exams()` é `security definer` porque conta pessoas (`user_exams`) e lê se o aviso já foi
  (`notifications`), que o admin não lê pelo RLS; para quem não é admin devolve vazio.
- A linha do cabeçalho e a seção só aparecem em concurso privado; erro na consulta esconde a dica em vez de quebrar a
  página.

## Arquivos

Ver "Onde". Migration `supabase/migrations/20261228100000_catalog_duplicates.sql`.

## Testes

- `src/lib/exams/duplicates.test.ts`: agrupa por arquivo, por chave, pela ligação com uma terceira cópia, ordem
  (duplicados primeiro), concurso do catálogo preferido pelo mesmo edital, sem arquivo não agrupa.
- `tests/integration/catalog-duplicates.test.ts`: a chave ignora maiúsculas, acentos e espaços (e não abre sem
  sessão); `catalog_matches` mostra o do catálogo à dona e nada a outra conta; só a dona dispensa a linha da cópia; `admin_private_exams` vazio para quem
  não é admin e completo para o admin; as actions recusam conta comum (até a dona); o admin avisa uma vez só e a dona
  recebe o aviso com o link certo; publicar aprova o pedido pendente e avisa quem pediu; depois de publicado, outra
  cópia do mesmo arquivo acha o do catálogo.

## Limitações

- Título igual não garante que é o mesmo concurso (edições de anos diferentes): por isso nada é automático.
- Telas não conferidas no navegador por este trabalho (sem prints nem smoke).
