# Sino e lista de avisos

## O que faz

Mostra quantos avisos não lidos a pessoa tem, em qualquer página logada, e lista todos em `/avisos`.

## Onde

- Sino: [src/components/app-shell/notification-bell.tsx](../../../src/components/app-shell/notification-bell.tsx),
  usado em [src/app/(app)/layout.tsx](../../../src/app/%28app%29/layout.tsx).
  - Computador: linha "Avisos" logo abaixo do logo no menu lateral, com a contagem num selo à direita (mesmo visual dos
    links do menu). O logo ocupa a largura toda do menu, por isso não cabe um ícone ao lado dele.
  - Celular: ícone de sino na barra do topo, antes do botão de tema, com o selo no canto (`99+` acima de 99).
- Lista: `/avisos` ([src/app/(app)/avisos/page.tsx](../../../src/app/%28app%29/avisos/page.tsx)), ações em
  [actions.ts](../../../src/app/%28app%29/avisos/actions.ts).

## Fluxo

1. O sino é um componente de servidor dentro de `<Suspense>` no layout; enquanto carrega aparece o mesmo link sem a
   contagem (`NotificationBellFallback`, também de servidor, para não quebrar a validação "instant"). A contagem é uma
   consulta `count` com `head: true` em `notifications` com `read_at` nulo (RLS: só as da pessoa), em `cache()` do
   React porque o layout desenha o sino duas vezes (menu lateral e barra do topo).
2. `/avisos` lista os avisos, mais novos primeiro, 30 por página (`?pagina=`). Abas **Todos** e **Não lidos (N)**
   (`?mostrar=nao-lidos`).
3. Cada aviso: ícone do tipo, tipo ("Fórum", "Inscrições", "Prova", "Edital", "Prova anterior", "Radar", "Catálogo",
   "Material"), data relativa no fuso da pessoa ("agora", "há 5 min", "há 3 h", "ontem", "há 4 dias", depois a data),
   marca "Não lido", título e texto.
4. **Abrir** (tocar no título): `openNotice` marca como lido e redireciona para o link do aviso (via
   `safeNextPath`). Sem link, só marca como lido.
5. **Marcar todos como lidos** (aparece quando há não lidos): `markAllNoticesRead`.
6. **Apagar** (lixeira de cada aviso, sem confirmação: aviso não é conteúdo da pessoa): `deleteNotice`.
7. As três ações chamam `revalidatePath("/", "layout")` para o sino atualizar junto.
8. Vazio: "Nenhum aviso por enquanto" (explica o que gera aviso, botão para o Radar); na aba Não lidos, "Nada novo".

## Regras e detalhes

- Toda action chama `requireUser()` e filtra por `user_id` além do RLS.
- A pessoa só pode mudar `read_at` (grant de coluna); título, texto e link não são editáveis.
- Avisos lidos somem depois de 90 dias ([daily_cron.md](daily_cron.md)); a página avisa isso no rodapé.

## Arquivos

`src/app/(app)/avisos/page.tsx`, `actions.ts`; `src/components/app-shell/notification-bell.tsx`;
`src/components/notifications/notice-kind-icon.tsx`; `src/lib/notifications/queries.ts`, `daily.ts` (`KIND_LABELS`,
`relativeTime`).

## Testes

`src/lib/notifications/daily.test.ts` (`relativeTime`). A tela não está no `scripts/smoke.mjs`.

## Limitações

- Não há "marcar como não lido".
- O link de abrir é um botão de formulário (marca como lido antes de ir), então não abre em outra aba com o botão do
  meio do mouse.
