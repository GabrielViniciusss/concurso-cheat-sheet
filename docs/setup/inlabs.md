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

## O que ainda não foi conferido (até existir a conta)

- O login de verdade: se o cookie vem na primeira resposta ou depois de um redirecionamento (o código aceita os dois).
- A resposta para arquivo inexistente: o exemplo oficial trata 404; qualquer resposta que não seja ZIP também conta
  como "não publicado".
- O parser com um edital real de abertura: foi testado com um XML escrito à mão no formato documentado
  (fontes em [../features/radar/sync.md](../features/radar/sync.md#diário-oficial-da-união-dou)).
- O tamanho do ZIP da seção 3 e o tempo de leitura dentro dos 300 s da função.
