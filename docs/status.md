# Status

Onde o projeto está, na ordem da seção 8 de [spec/prompt.md](spec/prompt.md). Atualize ao fechar trabalho: o próximo
agente começa por aqui.

| Etapa | Situação |
|---|---|
| 1. Base: projeto, banco com RLS, conta, visual, primeira publicação | **feita** e publicada |
| 2. Concurso na mão e biblioteca de materiais (leitor e editor) | **feita** e publicada |
| 3. Cronograma manual e tela "Hoje" | **próxima** |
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

## Pedidos do dono para etapas futuras

Pedidos feitos durante o trabalho que complementam a [spec](spec/prompt.md). Valem como parte dela.

- **Etapa 4 — classificação manual das questões** (2026-12-21): na tela de conferência da prova, selecionar várias
  questões de uma vez e definir matéria, assunto e dificuldade em lote. Na etapa 5 a IA só automatiza essa mesma
  classificação (preenche como sugestão; o fluxo manual continua existindo).
- **Etapa 4 — ranking de usuários no banco de questões** (2026-12-22): o banco de questões terá um ranking de
  usuários. Critérios (acertos, volume, por banca/matéria, período), escopo (geral ou por concurso) e privacidade
  (só nome de exibição; opção de não aparecer) ainda a definir com o dono antes de construir.

## Próximo passo

Etapa 3 (spec §5): tabelas de cronograma → sessões (dias) → blocos → leituras (material + seções, via
`src/lib/materials/sections.ts`) e listas; preferências de estudo em `user_exams.preferences` (dias, folgas, modo por
conteúdo ou por horas); montagem manual do cronograma; tela "Hoje" completa (contagem, progresso, sessão do dia com
anterior/hoje/próxima, semana em linha, cronograma recolhido, aviso de atraso); leitura aberta a partir do bloco com o
aviso "Para esta sessão: seções…" e as seções destacadas; resumo do "Hoje" de cada concurso no `/inicio`. "Hoje" entra
como primeiro item de `examNav` no lugar de "Resumo".

Pendências técnicas conhecidas (não bloqueiam):
- Tela de admin para publicar concursos e fluxo de sugestão de correção ao catálogo
  ([decisions/0006](decisions/0006-concurso-manual-privado.md)).
