# Editor e histórico de versões

## O que faz

Edita título e conteúdo; todo salvamento de texto cria uma versão; dá para ver qualquer versão e voltar a ela.

## Onde

`/materiais/[id]/editar` (`updateMaterial`), `/materiais/[id]/historico` (`restoreVersion`), `MarkdownEditor`
(texto e pré-visualização lado a lado no computador, abas "Escrever"/"Ver" no celular).

## Fluxo

1. Salvar com o texto mudado chama `save_material_version`: atualiza `content`, incrementa `current_version` e grava
   a linha em `material_versions` na mesma transação. Só o título mudou: não cria versão.
2. Histórico lista as versões (autor: você ou IA) e mostra o conteúdo de `?versao=N`.
3. "Voltar para esta versão" grava o conteúdo antigo como versão nova: nada se perde.

## Regras e detalhes

- Versões não se editam nem se apagam (sem grant de update/delete); somem só com o material.
- PDF não tem versões: para trocar o arquivo, cria-se outro material.
- O modo "apenas adicione" da IA (etapa 5) vai comparar antes/depois por código antes de chamar a função.
