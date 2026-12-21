# Documentação

Índice para pessoas e agentes. Comece por [status.md](status.md) (onde o projeto está) e pela pasta que responde à
sua pergunta. Regras gerais de código ficam no [CLAUDE.md](../CLAUDE.md) da raiz.

| Pasta / arquivo | O que tem | Quando abrir |
|---|---|---|
| [status.md](status.md) | Situação de cada etapa, pendências do dono do projeto, próximo passo | Sempre, ao começar uma tarefa |
| [spec/](spec/) | Especificação original do produto ([prompt.md](spec/prompt.md)) e a modelagem de dados ([modelagem.webp](spec/modelagem.webp)) | Para saber **o que** construir. Fonte da verdade do produto; não edite sem o dono pedir |
| [features/](features/) | O que **já está construído**: uma pasta por área, com README (rotas, dados, regras) e uma página por fluxo | Antes de mexer numa funcionalidade existente |
| [setup/](setup/) | Configuração de serviços e do ambiente: Supabase, Vercel, Anthropic, máquina local | Para configurar, publicar ou diagnosticar infraestrutura |
| [decisions/](decisions/) | Decisões de arquitetura com o porquê e as alternativas descartadas | Antes de mudar algo estrutural, para não desfazer uma decisão sem saber |
| [references.md](references.md) | Links externos e limites de planos conferidos (com data) | Para checar um limite ou achar a documentação de um serviço |

## Como manter

- Funcionalidade nova ou mudada: a página do fluxo em `features/<área>/` e, se mudou rota ou dado, o README da área.
- Configuração nova em algum serviço: `setup/<serviço>.md`.
- Escolha que alguém poderia questionar depois: um arquivo novo em `decisions/`, numerado.
- Etapa avançou ou pendência mudou: `status.md`.
- Nada de segredo (chave, senha, token) em nenhum arquivo daqui: o repositório é público.
