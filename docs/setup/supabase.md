# Supabase

- Projeto `vhkvmtpuokqbwjxxiueu`, região São Paulo (`sa-east-1`), plano Free (limites em
  [../references.md](../references.md)). Painel: https://supabase.com/dashboard/project/vhkvmtpuokqbwjxxiueu
- Chaves no formato novo: `sb_publishable_…` (pública) e `sb_secret_…` (só servidor).

## Conexão com o banco

Só pelo **pooler de sessão**: host `aws-1-sa-east-1.pooler.supabase.com`, porta 5432, usuário `postgres.<ref>`,
senha `SUPABASE_DB_PASSWORD`. O `aws-0-…` responde "tenant not found", e o host direto `db.<ref>.supabase.co` é só
IPv6 (não funciona no WSL).

[scripts/supabase-db.mjs](../../scripts/supabase-db.mjs) monta a URL a partir do `.env.local` e chama a CLI com
`--remote=<url>`, sem a senha aparecer no terminal. Não há `supabase login` nem Supabase local.

## Migrations

```bash
node scripts/supabase-db.mjs db push --dry-run
node scripts/supabase-db.mjs db push --yes    # a CLI roda em "modo agente" e exige --yes
npm run db:types
```

Passo a passo completo e modelo de tabela: skill `nova-migration`.

**Permissões:** este projeto **não concede privilégios padrão** em tabelas e funções novas (descoberto em
2026-12-21: o cliente com a chave secreta recebia `42501`). Toda tabela precisa de `grant` explícito para
`authenticated` e `service_role`; toda função com `revoke … from public` precisa de `grant execute … to service_role`.

## Auth

Configurado no painel (Authentication):

| Item | Valor | Situação |
|---|---|---|
| SMTP próprio | Gmail do projeto, `smtp.gmail.com`, porta 465, senha de app | feito (2026-12-20) |
| Rate limit de e-mail | 30/hora (padrão com SMTP próprio) | padrão |
| Site URL | `https://concursos-cheatsheet.vercel.app` | feito (script) |
| Redirect URLs | `https://concursos-cheatsheet.vercel.app/**`, `http://localhost:3100/**` | feito (script) |
| Modelos de e-mail e assuntos | arquivos de [supabase/templates/](../../supabase/templates/) | feito (script) |
| Confirmação de e-mail | ligada (padrão) | padrão |

Sem SMTP próprio o Supabase só envia e-mail para membros da equipe do projeto. Os links dos modelos usam
`{{ .SiteURL }}/auth/confirm?token_hash=…`, então o Site URL decide para onde os e-mails levam.

### Modelos de e-mail (Authentication → Emails → Templates)

| Modelo no painel | Arquivo | Assunto |
|---|---|---|
| Confirm signup | `confirmacao.html` | Confirme seu e-mail |
| Invite user | `convite.html` | Você foi convidado para o Concursos Cheatsheet |
| Reset password | `recuperacao.html` | Crie uma nova senha |
| Change email address | `troca-email.html` | Confirme o novo e-mail |
| Magic link | `link-magico.html` | Seu link de acesso |

### Configuração do Auth como código

Site URL, Redirect URLs, assuntos e modelos de e-mail ficam no repositório e são aplicados pela Management API:

```bash
node scripts/supabase-auth.mjs           # mostra o que difere do repositório (sem segredos)
node scripts/supabase-auth.mjs --apply   # grava
```

Para mudar um e-mail ou uma URL, edite [supabase/templates/](../../supabase/templates/) ou as constantes do
[script](../../scripts/supabase-auth.mjs) e rode com `--apply`; não edite pelo painel (a próxima aplicação
sobrescreve). Precisa de `SUPABASE_ACCESS_TOKEN` no `.env.local` (token pessoal com acesso total à conta do
Supabase: só local, nunca na Vercel). SMTP e rate limits continuam só no painel.
