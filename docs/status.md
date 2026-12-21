# Status

Onde o projeto está, na ordem da seção 8 de [spec/prompt.md](spec/prompt.md). Atualize ao fechar trabalho: o próximo
agente começa por aqui.

| Etapa | Situação |
|---|---|
| 1. Base: projeto, banco com RLS, conta, visual, primeira publicação | **feita** — falta só configuração no painel do Supabase (pendências) |
| 2. Concurso na mão e biblioteca de materiais (leitor e editor) | **próxima** |
| 3. Cronograma manual e tela "Hoje" | não começada |
| 4. Banco de questões, envio de prova em PDF, listas, marcações, caderno de erros | não começada |
| 5. IA: edital, chat, propostas, cronograma conversado, materiais, classificação, perfil da banca, inéditas, dúvidas | não começada; depende da chave ([setup/anthropic.md](setup/anthropic.md)) |
| 6. Simulados e discursiva | não começada |
| 7. Radar (PCI) e busca automática de provas | não começada |
| 8. Fórum, desempenho, compartilhamento, avisos | não começada |

Construído até agora: [features/](features/README.md). Publicado em https://concursos-cheatsheet.vercel.app.

## Pendências do dono do projeto

- [ ] Supabase: Site URL e Redirect URL de produção, e colar os modelos de e-mail
      ([setup/supabase.md](setup/supabase.md#auth)). Alternativa: criar um token pessoal em
      `SUPABASE_ACCESS_TOKEN` no `.env.local` para um agente aplicar pela API.
- [ ] Chave da API do Claude ([setup/anthropic.md](setup/anthropic.md)).
- [ ] Criar a própria conta no site e virar admin: `npm run admin:grant -- <e-mail>`.
- [ ] Revogar a senha de app do Gmail que passou por uma saída de comando e cadastrar uma nova no SMTP do Supabase.

## Próximo passo

Etapa 2: tabelas de concurso do catálogo, cargo, "meu concurso", material, versão do material e ligação
material ↔ tópico (ver [spec/modelagem.webp](spec/modelagem.webp)); cadastro de concurso na mão; biblioteca com
leitor e editor de Markdown, PDF por upload direto ao Storage, links e anotações.
