# Entrar

## O que faz

Login com e-mail e senha, voltando para a página que a pessoa tentou abrir.

## Onde

`/entrar`: [page.tsx](../../../src/app/%28auth%29/entrar/page.tsx) envolve
[sign-in-form.tsx](../../../src/app/%28auth%29/entrar/sign-in-form.tsx) em `<Suspense>` (o formulário lê
`useSearchParams`). Action `signIn` em [src/lib/auth/actions.ts](../../../src/lib/auth/actions.ts).

## Fluxo

1. `signInWithPassword` com os dados validados por `signInSchema`.
2. Sucesso: `redirect(safeNextPath(next))`, por padrão `/inicio`.
3. Erro: mensagem em português (ex.: "E-mail ou senha incorretos.", "Confirme seu e-mail antes de entrar…") e o
   e-mail continua preenchido.

## Parâmetros da URL

| Parâmetro | Efeito |
|---|---|
| `?next=/caminho` | destino depois do login; posto pelo proxy ao barrar uma rota privada |
| `?aviso=confirme-email` | alerta fixo "Conta criada! Falta confirmar o e-mail" (vem do cadastro) |
| `?erro=link-invalido` | alerta de link expirado ou já usado (vem de `/auth/confirm`) |

Com erro na tela, o alerta de `aviso` some para não competir com ele.

## Arquivos

Links "Esqueci a senha" ([password_recovery.md](password_recovery.md)) e "Criar conta" ([sign_up.md](sign_up.md))
ficam no próprio formulário.
