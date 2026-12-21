# Status

Onde o projeto está, etapa por etapa (ordem da seção 8 de [prompt.md](prompt.md)). Atualize ao fechar trabalho:
o próximo agente começa por aqui.

| Etapa | Situação |
|---|---|
| 1. Base: projeto, banco com RLS, conta, visual, primeira publicação | **feita localmente**; falta publicar (ver pendências) |
| 2. Concurso na mão e biblioteca de materiais (leitor e editor) | não começada |
| 3. Cronograma manual e tela "Hoje" | não começada |
| 4. Banco de questões, envio de prova em PDF, listas, marcações, caderno de erros | não começada |
| 5. IA: edital, chat, propostas, cronograma conversado, materiais, classificação, perfil da banca, inéditas, dúvidas | não começada; depende da chave da API |
| 6. Simulados e discursiva | não começada |
| 7. Radar (PCI) e busca automática de provas | não começada |
| 8. Fórum, desempenho, compartilhamento, avisos | não começada |

## Etapa 1: o que existe

- Next.js 16.5 (Cache Components) + Tailwind 4 + shadcn/ui com tema próprio, claro e escuro.
- Conta: cadastro com nome de exibição, confirmação por e-mail, login, recuperação de senha, troca de senha, perfil
  (nome e fuso), exclusão da conta com os dados. Rotas públicas e protegidas no [src/proxy.ts](../src/proxy.ts).
- Banco: `profiles` com RLS, papel `user`/`admin`, funções `is_admin()`, `display_names()` e `tables_without_rls()`.
- Testes: unitários (rotas, validação, mensagens de erro) e de integração com duas contas (RLS de `profiles`).
- Modelos de e-mail em português em [supabase/templates/](../supabase/templates/).

## Pendências do dono do projeto

- [ ] Colar os modelos de e-mail no Supabase (README, "Modelos de e-mail"). Sem isso, o link de confirmação do
      e-mail padrão não funciona com o login por cookie.
- [ ] Supabase → Authentication → URL Configuration: Redirect URLs com `http://localhost:3100/**` (porta nova) e,
      depois do deploy, o domínio da Vercel; Site URL = domínio da Vercel.
- [ ] Importar o repositório na Vercel e cadastrar as variáveis (README, "Publicação").
- [ ] Chave da API do Claude: aguardando o dono do plano Team ligar os créditos e criar o workspace
      `concursos-cheatsheet`; alternativa: créditos pré-pagos na conta Pro.
- [ ] Depois de criar a própria conta no site: `npm run admin:grant -- <seu e-mail>`.

## Decisões tomadas (e por quê)

- Cache Components mantido (padrão do Next 16.5): as telas logadas são "Partial Prerender", com a casca estática e os
  dados do usuário por streaming; os `<Suspense>` já dão os estados de carregamento.
- Login por cookie com `@supabase/ssr` e links de e-mail no formato `token_hash` → `/auth/confirm`: funcionam mesmo
  abrindo o e-mail em outro aparelho.
- E-mail via SMTP de uma conta Gmail do projeto enquanto não há domínio próprio; cai no spam no começo.
- Fusos: lista dos fusos brasileiros, padrão `America/Recife`.
