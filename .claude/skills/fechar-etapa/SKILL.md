---
name: fechar-etapa
description: Checklist para fechar uma etapa (ou um pedaço de trabalho) deste projeto — testes, build, prints, docs/status.md, README, mensagem de commit sugerida e publicação na Vercel. Use quando o trabalho pedido estiver pronto, antes do resumo final ao usuário.
---

# Fechar etapa

## 1. Verificar (tudo precisa passar; se algo falhar, diga com a saída)

```bash
npm run typecheck && npm run lint && npm test && npm run test:integration && npm run build
```

Com o build de produção no ar (`npm run build`, depois `npx next start -p 3100` em segundo plano; o `next dev` com o
Chromium já derrubou o WSL desta máquina por falta de memória), rode em segundo plano com log em `.screenshots/`:
`node scripts/smoke.mjs` (acrescente nele o fluxo novo da etapa; falha também com erro no
console do navegador). Depois a skill `conferir-telas` com as rotas que mudaram. Não diga que algo funciona se não foi testado de verdade
(ex.: integração com IA ou PCI sem chave/rede): diga o que ficou sem teste.

## 2. Documentar

Regra do CLAUDE.md: mudança sem doc não está pronta. Passe por `git status` arquivo a arquivo e pergunte, para cada
um, "o próximo agente precisa saber disso?". Rota, fluxo, regra, tabela, script, variável, config de serviço e comando
novos ou alterados sempre precisam. Confira também que nenhuma doc ficou dizendo o contrário do código.

- `docs/status.md`: situação da etapa, pendências do dono do projeto, próximo passo.
- `docs/features/<área>/<fluxo>.md` e o `README.md` da área (rotas, dados); área nova entra em `docs/features/README.md`.
- `docs/setup/<serviço>.md`: qualquer configuração feita em Supabase, Vercel, Anthropic ou no ambiente.
- `docs/decisions/NNNN-*.md`: escolha que alguém poderia questionar depois, com alternativas descartadas.
- `docs/references.md`: links e limites conferidos (com data).
- `CLAUDE.md`: só se surgiu regra ou armadilha nova que vale para qualquer tarefa futura.
- `README.md`: variáveis de ambiente novas (também em `.env.example`), passos de publicação, limites dos planos.
- Processo novo que vai se repetir: crie ou ajuste uma skill em `.claude/skills/`.

## 3. Commit e publicação

Commit e push só com autorização de quem está trabalhando (pedido na conversa ou preferência guardada na memória do
agente, ver CLAUDE.md → Git); sem ela, sugira a mensagem pronta. Formato: inglês, assunto curto no imperativo, corpo
com o porquê, linha `Co-Authored-By` do agente. Trabalho que são duas coisas vira dois commits.

A Vercel publica sozinha a `main`. Se a etapa trouxe variável de ambiente nova, ela precisa estar na Vercel **antes** do push (Settings → Environment Variables), senão o build ou a
tela quebram. Depois do deploy, abra o link publicado e confira login e a tela nova. Confira também o CI do commit
(`gh run list --limit 3`; ver `docs/setup/ci.md`): ele não bloqueia a publicação, então uma falha ali se corrige no
commit seguinte.

## 4. Resumo para o usuário (em pt-BR)

Link publicado, o que foi feito, como testar (passo a passo curto), o que ficou pendente e a lógica das partes
importantes — sem listar arquivo por arquivo.

## 5. claude-sync

Se a memória do projeto mudou, commit e push em `~/claude-sync` (a memória deste projeto mora em
`~/claude-sync/memory-concursos/`).
