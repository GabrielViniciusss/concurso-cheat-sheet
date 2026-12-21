# Status

Onde o projeto está, na ordem da seção 8 de [spec/prompt.md](spec/prompt.md). Atualize ao fechar trabalho: o próximo
agente começa por aqui.

| Etapa | Situação |
|---|---|
| 1. Base: projeto, banco com RLS, conta, visual, primeira publicação | **feita** e publicada |
| 2. Concurso na mão e biblioteca de materiais (leitor e editor) | **próxima** |
| 3. Cronograma manual e tela "Hoje" | não começada |
| 4. Banco de questões, envio de prova em PDF, listas, marcações, caderno de erros | não começada |
| 5. IA: edital, chat, propostas, cronograma conversado, materiais, classificação, perfil da banca, inéditas, dúvidas | não começada; depende da chave ([setup/anthropic.md](setup/anthropic.md)) |
| 6. Simulados e discursiva | não começada |
| 7. Radar (PCI) e busca automática de provas | não começada |
| 8. Fórum, desempenho, compartilhamento, avisos | não começada |

Construído até agora: [features/](features/README.md). Publicado em https://concursos-cheatsheet.vercel.app.

## Pendências do dono do projeto

- [ ] Chave da API do Claude ([setup/anthropic.md](setup/anthropic.md)).

Feito em 2026-12-21: Auth do Supabase em produção (URLs e modelos de e-mail via `scripts/supabase-auth.mjs`), conta
do dono criada e promovida a administradora.

## Próximo passo

Etapa 2: tabelas de concurso do catálogo, cargo, "meu concurso", material, versão do material e ligação
material ↔ tópico (ver [spec/modelagem.webp](spec/modelagem.webp)); cadastro de concurso na mão; biblioteca com
leitor e editor de Markdown, PDF por upload direto ao Storage, links e anotações.
