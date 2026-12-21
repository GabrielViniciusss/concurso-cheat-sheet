---
name: nova-tela
description: Padrão para criar uma tela (rota) nova no app deste projeto — página logada com Suspense, estados vazio/carregando/erro, navegação no celular e no computador, texto em pt-BR e Server Actions. Use ao criar ou reestruturar uma página.
---

# Nova tela

## Estrutura da rota

Telas logadas ficam em `src/app/(app)/<rota>/`. Com Cache Components, a página não pode ler sessão fora de
`<Suspense>`:

```tsx
import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Materiais" };

export default function Page() {
  return (
    <div className="mx-auto max-w-page">          {/* max-w-reading para texto longo */}
      <PageHeader title="Materiais" description="…" />
      <Suspense fallback={<Skeleton… />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const user = await requireUser();
  // dados via createClient() de @/lib/supabase/server (RLS faz o resto)
}
```

- Parâmetros de rota e `searchParams` também só dentro do `<Suspense>` (leia `params` no filho async ou use
  `useSearchParams` num client component dentro do boundary).
- `new Date()` em Server Component: depois de `await io()` (já coberto se veio depois de `requireUser()`).
- Rota pública nova: inclua em `PUBLIC_PATHS` de `src/lib/auth/routes.ts` e no teste `routes.test.ts`.

## Estados obrigatórios

- **Carregando:** `fallback` com `Skeleton` no formato do conteúdo.
- **Vazio:** `EmptyState` (`src/components/empty-state.tsx`) dizendo o que falta e com a ação principal.
- **Erro:** `error.tsx` já cobre o app; para erro esperado (ex.: sem permissão), mostre mensagem própria ou
  `notFound()`.

## Navegação

- Seção de primeiro nível: entrada em `MAIN_NAV` (`src/components/app-shell/nav-items.ts`) — aparece no menu lateral
  e na barra inferior. A barra inferior comporta no máximo 5 itens.
- Dentro de um concurso: seção nova entra em `examNav(id)` (menu lateral). A barra inferior (`examBottomNav`) tem
  no máximo 5; o que não cabe vai para a página "Mais" (`/concursos/[id]/mais`) e entra em `isInMore`. Meta da spec
  §7: **Hoje, Materiais, Questões, Chat, Mais** (ver docs/features/ui/navigation.md).
- Página que lê `searchParams` e aparece de novo pela navegação: lembre que a anterior fica escondida no DOM
  (Activity); em teste de navegador, filtre `{ visible: true }` ou limite o seletor à página atual.
- No computador, aproveite a largura (lista + detalhe, material ao lado do chat), não estique a tela do celular.

## Formulários

Server Action em `actions.ts` ao lado da página (`"use server"`), começando por `requireUser()`, validando com zod e
devolvendo `FormState`. No cliente, `useActionState` + `Field`, `FormMessage` e `SubmitButton` de
`src/components/forms.tsx`. Mensagens de erro em português, acionáveis.

## Texto e visual

- Português do Brasil, direto, sem jargão técnico. Uma ação principal por tela.
- Só tokens do tema (`bg-card`, `text-muted-foreground`, `bg-highlight`, `text-primary`…), nunca cor literal.
- Ícones `lucide-react` com `aria-hidden` quando decorativos; botões só com ícone levam `aria-label`.

## Conferir

Rode a skill `conferir-telas` com a rota nova antes de dizer que está pronto.

## Documentar

No mesmo trabalho, crie ou atualize `docs/features/<área>/<fluxo>.md` e o `README.md` da área (tabela de rotas e de
fluxos). Mexeu numa tela que já existe? A página dela muda junto.
