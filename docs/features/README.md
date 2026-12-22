# Funcionalidades

O que já está construído, organizado em **áreas** (uma pasta cada) e, dentro delas, uma página por **fluxo**.

- `<área>/README.md`: visão geral da área, ou seja, o que ela cobre, rotas, dados (tabelas, funções, buckets), regras
  que valem para todos os fluxos, arquivos principais, testes e limitações. Comece por ele.
- `<área>/<fluxo>.md`: um fluxo só. Formato: **o que faz**, **onde** (rota, componente), **fluxo** passo a passo,
  **regras e detalhes**, **arquivos**, **testes**, **limitações** (só se houver).

Nomes de pasta e de arquivo em inglês e `snake_case` (`auth/sign_in.md`); o texto, em português. Fluxo novo vira
página nova na área (e linha na tabela do README dela); área nova vira pasta nova e linha aqui.

| Área | Etapa | O que cobre |
|---|---|---|
| [auth/](auth/README.md) | 1 | Cadastro, login, recuperação de senha, links de e-mail, sessão e proteção de rotas |
| [account/](account/README.md) | 1 | Perfil, troca de senha, exclusão da conta, papel de administrador |
| [ui/](ui/README.md) | 1 | Tema, navegação, formulários, avisos e estados vazio/carregando/erro |
| [exams/](exams/README.md) | 2 | Concurso do catálogo e "meu concurso": cadastro na mão, conteúdo programático, regras, cobertura |
| [materials/](materials/README.md) | 2 | Biblioteca: Markdown, PDF, link, anotação; leitor, versões, ligações com tópicos, cópia adaptada |
| [schedule/](schedule/README.md) | 3 | Cronograma por conteúdo (dias → blocos → leituras), tela "Hoje", reorganização do atraso |
| [questions/](questions/README.md) | 4 | Provas em PDF extraídas por código, conferência, banco com filtros, listas, marcações, erros, ranking |
| [ai/](ai/README.md) | 5 | Camada de IA (provedor, cota, tarefas em etapas), propostas, chat do concurso e "Preparar com IA"; a IA de cada área fica na pasta dela (edital, materiais e biblioteca comum, classificação, perfil da banca, inéditas, dúvidas) |
| [mocks/](mocks/README.md) | 6 | Simulados: do banco pelas regras do edital, prova anterior, folha de respostas com PDF; modo prova com cronômetro, resultado por bloco |
| [essays/](essays/README.md) | 6 | Discursiva: temas no formato do edital (à mão ou pela IA), escrita com cronômetro e linhas, espelho, correção com IA e histórico |
| [radar/](radar/README.md) | 7 | Radar de concursos: fontes (catálogo, Diário Oficial, PCI desligada), sincronização diária, filtros, "vou fazer esse", pedidos para o catálogo, busca na web |
| [forum/](forum/README.md) | 8 | Fórum da questão (escondido até responder) e do concurso do catálogo, publicar dúvida da IA, útil, denúncia, moderação |
| [performance/](performance/README.md) | 8 | Desempenho por concurso: acertos por matéria e assunto, evolução semanal, simulados × mínimos, cobertura do edital, pontos fracos |
| [notifications/](notifications/README.md) | 8 | Avisos no site: sino, lista, gatilhos (fórum, edital, prova nova, catálogo, compartilhamento) e cron diário (prazos, filtros salvos do Radar) |

Próximas (ainda não construídas, ver [../status.md](../status.md)): adaptador do Claude (quando houver chave).
