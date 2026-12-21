# Biblioteca e materiais do concurso

## O que faz

Lista os materiais da pessoa, cria novos e mostra os de cada concurso.

## Onde

`/materiais` (todos), `/concursos/[id]/materiais` (ligados ao concurso), `/concursos/[id]/materiais/adicionar`
(trazer da biblioteca). Lista em `MaterialList`; criação em `/materiais/novo` (`createMaterial`).

## Fluxo

1. "Novo material" oferece os quatro tipos. Vindo de um concurso, o link leva `&concurso=<id>` e o material nasce
   ligado a ele.
2. Cada item mostra tipo, data, concursos ligados e a marca de IA não revisada.
3. No concurso, o ícone de desligar tira o material só dali (`setExamLink`); ele continua na biblioteca.

## Regras e detalhes

- Busca por título com `ilike` (caracteres `%`/`_` escapados), até 500 itens.
- Anotação exige texto; link exige URL `http(s)`; PDF exige o arquivo enviado.
