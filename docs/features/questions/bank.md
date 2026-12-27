# Banco de questões

## O que faz

Lista as questões que a pessoa pode ver (originais publicadas, as próprias, as inéditas aprovadas e as inéditas que ela
mesma gerou e ainda esperam revisão; recusadas ficam fora, ver [ineditas.md](ineditas.md)), com filtros
combináveis, contagem, filtros salvos e "Criar uma lista com estas questões" (spec §4.5).

## Onde

| Rota | O que mostra |
|---|---|
| `/questoes` | banco geral, com "Nova questão" e "Enviar prova" |
| `/concursos/[id]/questoes` | aba do concurso: só as matérias do edital do cargo e a banca do concurso |

Componente [src/components/questions/bank.tsx](../../../src/components/questions/bank.tsx); busca na função SQL
`search_questions` (migrations `20261223120000_question_search.sql` e correções `…140000`, `…150000`).

## Filtros

Na URL, em português, para dar para compartilhar o link (`FILTER_KEYS` em `model.ts`):

| Parâmetro | Filtro |
|---|---|
| `busca` | texto do enunciado (`websearch_to_tsquery` em português) |
| `materia`, `assunto` | matéria e assunto (o assunto aparece depois de escolher a matéria) |
| `situacao` | não respondidas, acertei, errei (pela última resposta), difíceis, para revisar, favoritas, com dúvida salva (`doubt`, [doubts.md](doubts.md)) |
| `banca`, `ano`, `orgao`, `cargo` | dados da prova (órgão e cargo por trecho, sem acento); a inédita entra pela banca de estilo (`questions.banca_id`) |
| `formato`, `dificuldade`, `origem` | múltipla escolha ou certo/errado; 1–3; original, inédita, minha ou da comunidade |
| `prova` | uma prova anterior (link "Resolver as questões desta prova") |
| `todas=1` | mostra também anuladas e possivelmente desatualizadas (ocultas por padrão) |
| `pagina` | 20 por página |

- No celular os filtros ficam num painel recolhido ("Filtros (n)"); no computador, sempre abertos ao lado.
- Aba do concurso: o recorte pela banca (`scope_banca`) vale para questões de prova e para inéditas no estilo da
  banca; as sem banca (as próprias da pessoa e inéditas sem banca) continuam. "Ver de todas as bancas" (`todas-bancas=1`) tira o recorte. Sem matérias no edital, não filtra
  por matéria.
- Com o filtro `banca` ativo, o topo mostra o link "Perfil da banca …" ([banca_profile.md](banca_profile.md)).
- **Salvar este filtro** (`saved_filters`, por concurso ou geral) vira um atalho no topo; o "x" apaga.
- **Criar uma lista** congela as questões que o filtro encontra agora (10, 20, 30, 50, 100, 200 ou todas até 200),
  com o nome sugerido a partir do filtro.
- Cada questão aparece já resolvível ([solving.md](solving.md)); a ordem é prova mais recente, depois número.

## Arquivos

`bank.tsx`, `bank-actions.tsx`, `filter-panel.tsx`, `questions-tabs.tsx` em `src/components/questions/`;
`parseFilter`, `filterToParams`, `filterToQuery` em `src/lib/questions/model.ts`; `searchBank`, `searchIds` em
`queries.ts`.

## Testes

- `src/lib/questions/model.test.ts`: filtro lido da URL, ida e volta, anuladas ocultas, recorte do concurso.
- `tests/integration/rls-questions.test.ts`: busca por prova, situação pelo histórico de quem chama, texto, formato,
  recorte de banca.
- `scripts/smoke.mjs`: aba do concurso encontra a questão da matéria do edital e cria a lista.
