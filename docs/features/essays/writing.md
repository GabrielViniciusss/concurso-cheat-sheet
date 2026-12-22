# Escrever uma tentativa

## O que faz

A área de escrita de uma tentativa: texto numa largura confortável, salvamento automático (no site e no aparelho),
cronômetro que sobrevive a recarregar a página, contagem de palavras, estimativa de linhas da folha manuscrita e envio
com confirmação.

## Onde

`/concursos/[id]/discursiva/tentativa/[attemptId]` enquanto `submitted_at` é nulo; componente
`src/components/essays/essay-writer.tsx`. No computador, o tema (aberto) e o espelho (fechado) ficam numa coluna à
esquerda, fixa ao rolar; no celular, em cima do texto.

## Fluxo

1. A barra de andamento (fixa no topo ao rolar) mostra o cronômetro, as palavras, as linhas estimadas com os limites do
   tema e o estado do salvamento.
2. **Cronômetro:** conta a partir de `started_at` (do banco), então continua certo depois de recarregar ou voltar outro
   dia. Com limite, conta para trás; no fim mostra "Tempo esgotado (+mm:ss)" e um aviso, **sem bloquear nem apagar**
   o texto.
3. **Salvar:** 1,5 s depois de parar de digitar, `saveAttemptText(id, texto)` grava `text` (só funciona antes do envio).
   Também salva ao esconder a aba, ao sair da página e com Ctrl/⌘+S. Estados: "Salvo", "Alterações não salvas",
   "Salvando…" e "Não salvo" com **Tentar de novo** (e nova tentativa automática quando a conexão volta).
4. **Cópia no aparelho:** cada mudança vai para `localStorage` (`discursiva:<id>`). Ao abrir, se a cópia for diferente
   do texto do site e mais nova que o `updated_at` dele, ela é restaurada, avisada e salva.
5. **Linhas:** `estimateLines` (puro) usa `CHARS_PER_LINE = 65` caracteres por linha, quebra palavras inteiras, cada
   parágrafo começa numa linha nova com recuo de 4 caracteres, linhas em branco não contam. Abaixo do mínimo ou acima do
   máximo, o número fica destacado e o texto de ajuda explica.
6. **Enviar** abre a confirmação com palavras, linhas, tempo e aviso de limite; `submitAttempt` grava o texto final e
   `submitted_at`, apaga a cópia do aparelho e a página passa a mostrar o resultado ([ai_correction.md](ai_correction.md)).
7. **Descartar tentativa** (com confirmação) apaga o rascunho.

## Regras e detalhes

- Texto limitado a 30.000 caracteres (o mesmo `check` do banco).
- O tempo usado no histórico é `submitted_at − started_at`, mesmo que a pessoa tenha fechado a página no meio.
- A página anterior fica escondida (Activity) ao navegar: a limpeza do efeito salva o que faltava; ao voltar, o
  efeito roda de novo.

## Arquivos

`essay-writer.tsx`, `src/lib/essays/model.ts` (`countWords`, `estimateLines`, `lineStatus`, `formatElapsed`),
`actions.ts` (`saveAttemptText`, `submitAttempt`, `deleteAttempt`), página `tentativa/[attemptId]/page.tsx`.

## Testes

`model.test.ts` (palavras, linhas, limites, tempo). O envio e a regra "texto só muda antes do envio" estão em
`rls-mocks-essays.test.ts`.

## Limitações

O cronômetro usa o relógio do aparelho contra o `started_at` do banco; um relógio muito errado desloca a contagem.
