# Avisos e estados

## O que faz

Mensagens depois de um redirecionamento e os estados vazio, carregando e erro que toda tela precisa ter.

## Onde

- `Notice` ([notice.tsx](../../../src/components/notice.tsx)): lê `?aviso=` e mostra um toast (sonner), depois limpa a
  URL. Chaves: `senha-alterada`, `conta-excluida`. Aviso novo = chave nova no mapa `NOTICES`.
- `EmptyState` ([empty-state.tsx](../../../src/components/empty-state.tsx)): ícone, título, texto e ação.
- Carregando: `Skeleton` do shadcn no `fallback` do `<Suspense>` de cada página.
- Erro: [src/app/error.tsx](../../../src/app/error.tsx) (com "Tentar de novo") e
  [src/app/not-found.tsx](../../../src/app/not-found.tsx), em português.

## Regras e detalhes

Aviso que precisa ficar na tela (não some sozinho), como o "Falta confirmar o e-mail" do login, é um `Alert` na
própria página, não um `?aviso=` de toast.
