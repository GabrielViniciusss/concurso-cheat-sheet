# Vercel

- Projeto `concursos-cheatsheet` no escopo pessoal do dono, ligado ao repositório GitHub
  `GabrielViniciusss/concurso-cheat-sheet`. Criado pela CLI (`vercel link`) em 2026-12-21; `.vercel/` é local e
  ignorado pelo git.
- **Publicação:** todo push na `main` vira deploy de produção; outras branches viram preview.
- Domínio: `https://concursos-cheatsheet.vercel.app`.
- Plano Hobby (uso pessoal, não comercial; funções com tempo limitado).

## Variáveis (produção e preview)

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (sensível),
`NEXT_PUBLIC_SITE_URL` (= domínio). Variável nova precisa entrar aqui **antes** do push que a usa.

Para cadastrar a partir do `.env.local` sem expor o valor, rode a CLI com `--value` lendo do arquivo dentro de um
script (nunca digite o valor na linha de comando visível):

```bash
npx vercel env add NOME production --value "<valor>" --sensitive --force --yes
npx vercel env ls
```

Variáveis `NEXT_PUBLIC_*` entram no bundle no build: mudou, precisa de novo deploy.

## Particularidades

- `vercel link` acrescenta `.vercel` e `.env*` ao `.gitignore`. A linha `.env*` anula a exceção do `.env.example`:
  desfaça essa mudança.
- Prefira publicar por push (o build roda do GitHub) a `vercel deploy` local, que envia a pasta da máquina.
- Conferir um deploy: `npx vercel ls concursos-cheatsheet` e `npx vercel inspect <url> --logs`.
