# Procurar na web

## O que faz

Formulário "Procurar concursos abertos para …" no Radar: a IA pesquisa na web na hora e mostra a resposta, as fontes e
as sugestões de pesquisa do Google **só para quem pediu**. Nada é guardado.

## Onde

Seção no fim da lista de `/radar`, só quando `webSearchAvailable()` (IA configurada com provedor que busca e
`AI_WEB_SEARCH=on`). Componente [src/components/radar/web-search.tsx](../../../src/components/radar/web-search.tsx);
action `searchWeb` em [src/app/(app)/radar/actions.ts](../../../src/app/%28app%29/radar/actions.ts).

## Fluxo

1. A pessoa digita cargo, área ou lugar (3 a 200 caracteres).
2. `webSearch` (`src/lib/ai`, modelo leve, 50 s) com um prompt em português pedindo concursos abertos ou previstos com
   órgão, banca, cargos, vagas, salário, inscrições e link oficial, sem inventar; o texto da pessoa é só o assunto.
3. A resposta volta no estado do formulário e aparece como texto simples (o React escapa; nenhum HTML do modelo), as
   fontes como links e `suggestionsHtml` num `iframe` com `srcDoc` e `sandbox="allow-popups
   allow-popups-to-escape-sandbox"`.
4. Erros e cota pelo `aiErrorMessage` (cota da pessoa, do site, IA fora).

## Regras e detalhes

- Termos do "Grounding with Google Search" do Gemini: o resultado só pode ser mostrado a quem perguntou, sem alteração
  e com as sugestões de pesquisa; não pode ir para banco nem cache. Por isso a busca não alimenta o Radar
  ([decisão 0011](../../decisions/0011-radar-pci-depende-de-autorizacao.md)).
- Cada consulta de busca pesa na cota como uma resposta longa (`AI_WEB_SEARCH_QUERY_TOKENS`, `src/lib/ai`).

## Limitações

- **Não testado ao vivo:** o plano gratuito do Gemini não tem busca (429); o formulário fica escondido neste ambiente.
