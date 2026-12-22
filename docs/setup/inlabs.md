# INlabs (Diário Oficial da União)

Fonte `dou` do Radar ([../features/radar/sync.md](../features/radar/sync.md#diário-oficial-da-união-dou)): os dados
abertos da Imprensa Nacional, um ZIP de XML por seção e dia. Gratuito, de domínio público, mas exige conta.

## O que o dono precisa fazer

1. Criar a conta gratuita em https://inlabs.in.gov.br (cadastro com e-mail e senha). Use uma senha só para isso.
2. Pôr as credenciais no `.env.local` (para testar na máquina) e na Vercel como **sensíveis**, em produção, antes do
   push que precisar delas ([vercel.md](vercel.md)):
   - `INLABS_EMAIL`
   - `INLABS_PASSWORD`

   Nunca cole os valores no chat nem num comando visível; para a Vercel, use o método de [vercel.md](vercel.md) que lê
   do arquivo.
3. Rodar a sincronização uma vez na mão (Vercel → Cron Jobs → `/api/cron/radar` → "Run", depois das 10h de Brasília
   num dia útil) e conferir no Radar, como admin, se a fonte "Diário Oficial da União" ficou sem erro e trouxe itens.

Sem as duas variáveis a fonte fica desligada: o cron não a chama e o Radar não a mostra.

## Como o site usa

Login em `logar.php`, cookie `inlabs_session_cookie`, download de `DO3` e `DO3E` do dia com o cabeçalho
`origem: 736372697074`, seguindo o exemplo oficial (`github.com/Imprensa-Nacional/inlabs`,
`public/python/inlabs-auto-download-xml.py`). Os arquivos saem às 10h (Brasília); o INlabs guarda 4 meses. O site não
guarda os ZIPs: lê na memória e grava só os editais de abertura de concurso.

## O que já foi conferido (2026-12-22)

- Login, cookie, download da `DO3` e descompactação funcionam contra o serviço real (conta criada pelo dono).
- Tamanho da seção 3: 3,5 a 7 MB por dia, 2,4 a 3,2 mil XMLs, nenhum acima de 200 KB; ler e analisar um dia leva
  menos de 0,5 s, longe dos 300 s da função.
- O parser foi calibrado com os ZIPs de 17, 18 e 21/12/2026 ([../features/radar/sync.md](../features/radar/sync.md#medição-nos-arquivos-reais-17-18-e-21122026-seção-3)).
  Para estudar mais dias, baixe os ZIPs para `.fixtures/dou/` (ignorada pelo git: o repositório é público) e nunca os
  copie para dentro de `src/` ou dos testes; nos testes vão só trechos curtos reescritos.

- Arquivo inexistente: a `DO3E` de dias sem edição extra voltou com um corpo de 245 bytes que não é ZIP (não um 404).
  O código trata qualquer resposta que não seja ZIP como "não publicado".

## O que ainda não foi conferido

- A seção extra `DO3E` num dia em que ela exista.
