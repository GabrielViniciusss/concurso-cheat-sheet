# Criar conta

## O que faz

Cadastro aberto a qualquer pessoa, com nome de exibição, e-mail e senha. A conta só entra depois de confirmar o e-mail.

## Onde

`/cadastrar` ([page.tsx](../../../src/app/%28auth%29/cadastrar/page.tsx)), action `signUp` em
[src/lib/auth/actions.ts](../../../src/lib/auth/actions.ts).

## Fluxo

1. A pessoa preenche nome, e-mail, senha e "Confirme a senha". Antes do botão, um aviso diz que vai chegar um e-mail
   de confirmação.
2. `signUpSchema` valida (nome 1–60, e-mail, senha ≥ 8, senhas iguais: "As senhas não conferem.").
3. `supabase.auth.signUp` com `display_name` nos metadados. O gatilho `on_auth_user_created` cria o perfil.
4. Redireciona para `/entrar?aviso=confirme-email`, que mostra "Conta criada! Falta confirmar o e-mail"
   ([sign_in.md](sign_in.md)).
5. O e-mail "Confirme seu e-mail" leva a `/auth/confirm?type=email`, que cria a sessão e abre `/inicio`
   ([email_links.md](email_links.md)).

Se a confirmação de e-mail for desligada no Supabase, `signUp` já devolve sessão e a action vai direto para
`/inicio`.

## Regras e detalhes

- Erro de validação ou do Supabase devolve nome e e-mail em `FormState.values` (o React 19 limpa o formulário depois
  da action); senhas nunca voltam.
- E-mail já cadastrado: "Já existe uma conta com esse e-mail." (código `user_already_exists`/`email_exists`).
- Campos de senha com botão de mostrar/ocultar ([../ui/forms.md](../ui/forms.md)).

## Testes

`schemas.test.ts` (senhas diferentes, nome vazio). O redirecionamento depois de um cadastro com sucesso não tem teste
automático (mandaria um e-mail de verdade).
