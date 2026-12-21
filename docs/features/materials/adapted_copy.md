# Cópia adaptada

## O que faz

Cria um material novo a partir de outro, guardando a origem, para ter conteúdo diferente sem mexer no original.

## Onde

Botão "Cópia adaptada" no leitor; action `copyMaterial(materialId, userExamId)`.

## Fluxo

1. Copia tipo, conteúdo, link e marcas de IA; título ganha "(cópia)"; `source_material_id` aponta para o original.
2. PDF: o arquivo é copiado no Storage para um caminho novo (apagar um não afeta o outro).
3. Com `userExamId` (uso futuro a partir de um concurso), a cópia entra no lugar do original naquele concurso.
4. O leitor da cópia mostra "Cópia adaptada de …" com link para a origem.
