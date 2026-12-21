# 0002 — Login por cookie e links de e-mail com `token_hash`

**Contexto.** Next.js com Server Components e Server Actions precisa da sessão no servidor. Os modelos de e-mail
padrão do Supabase usam `{{ .ConfirmationURL }}` (fluxo PKCE), que só funciona no mesmo navegador que pediu o link.

**Decisão.** `@supabase/ssr` com sessão em cookie, renovada pelo `src/proxy.ts`; identidade conferida com
`getClaims()`. Todos os links de e-mail levam a `/auth/confirm?token_hash=…&type=…&next=…`, que chama `verifyOtp`.

**Por quê.** É comum abrir o e-mail no celular depois de se cadastrar no computador; com `token_hash` o link funciona
em qualquer aparelho.

**Alternativas descartadas.** Modelos padrão com PKCE (quebram entre aparelhos); sessão só no navegador (Server
Components não veriam o usuário).

**Consequências.** Os modelos de [supabase/templates/](../../supabase/templates/) precisam estar colados no painel e o
Site URL precisa apontar para o domínio certo ([../setup/supabase.md](../setup/supabase.md)).
