# Publicar uma dúvida no fórum da questão

## O que faz

De uma dúvida salva (pergunta da pessoa + resposta da IA), cria uma discussão no fórum da questão com a marca
"Resposta da IA" (spec §4.5 "Tirar dúvida com a IA").

## Onde

| Rota / componente | O que mostra |
|---|---|
| "Suas dúvidas salvas" no cartão da questão (`saved-doubts.tsx`) | botão **Publicar no fórum da questão** em cada dúvida |
| `/questoes/duvidas` | o mesmo botão em cada dúvida cuja questão é do banco compartilhado |

Formulário `PublishDoubtForm` em `src/components/forum/post-forms.tsx`; action `publishDoubt` em
[src/app/(app)/forum/actions.ts](../../../src/app/%28app%29/forum/actions.ts); texto inicial `doubtPostBody` em
`src/lib/forum/model.ts`.

## Fluxo

1. **Publicar no fórum da questão** abre o formulário com o texto pronto:
   `**Minha dúvida:** <pergunta>` + `**Resposta da IA:**` + a resposta (cortado em 10.000 caracteres).
2. A pessoa revisa e edita (aba "Ver" mostra como fica) e toca em **Publicar no fórum**.
3. O servidor lê a dúvida (RLS: só as dela), confere que a questão é do banco compartilhado e que a pessoa não está
   bloqueada, e grava `forum_posts` com `ai_answer = true`.
4. Pronto: "Publicado no fórum da questão." e **Ver no fórum** (`/questoes/<id>/forum#p-<id>`).

## Regras e detalhes

- O botão só aparece em questão do banco compartilhado; a action confere de novo.
- A marca "Resposta da IA" fica mesmo que a pessoa edite o texto (antes ou depois). A dúvida salva só existe se a
  resposta veio da IA de verdade (assinatura HMAC conferida ao salvar, ver
  [../questions/doubts.md](../questions/doubts.md)).
- Publicar não apaga a dúvida salva; publicar de novo cria outra discussão.
- Limite de 5 publicações por minuto e bloqueio valem aqui também.

## Testes

`tests/integration/forum-flow.test.ts` (a mesma leitura e gravação da action, recusa em questão privada) e
`src/lib/forum/model.test.ts` (`doubtPostBody`).
