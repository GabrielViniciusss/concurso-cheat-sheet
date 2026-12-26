# 0006 — Concurso cadastrado na mão fica privado até um admin publicar

**Contexto.** A spec separa o concurso do catálogo (compartilhado, lido uma vez) do "meu concurso" (privado), e diz
que correções de usuários ao catálogo viram sugestão para o administrador aprovar. Na etapa 2 o concurso é digitado
à mão, sem conferência.

**Decisão.** Todo concurso criado por usuário entra em `exams` com `is_public = false`: só quem criou vê, entra e
edita. Um admin publica (`is_public = true`); daí em diante só admin edita, e qualquer conta com login vê e pode
entrar nele. Radar (etapa 7) e leitura de edital (etapa 5) criam ou reaproveitam concursos públicos.

**Por quê.** Evita que dados digitados por uma pessoa (possivelmente errados ou de teste) apareçam para todos, sem
criar um segundo modelo de dados: o mesmo concurso vira compartilhado quando conferido. Respeita "correção ao
catálogo passa pelo admin" desde já.

**Alternativas descartadas.** Concurso manual como dado só do "meu concurso" (duplicaria cargo, tópicos e regras em
outro formato); catálogo aberto a edição de todos (contraria a spec).

**Consequências.** Ao excluir a conta, concursos privados criados pela pessoa saem junto (`deletePrivateExams`); os
públicos ficam, com `created_by` nulo. Na etapa 7 entrou o pedido para o catálogo (quem criou sugere, o admin aprova
em `/radar/pedidos`: [../features/radar/catalog_requests.md](../features/radar/catalog_requests.md)); falta o fluxo de
sugestão de correção de um concurso já público. Na revisão de 2026-12-26 o admin passou a publicar direto e a avisar as cópias
privadas de um concurso do catálogo ([0013](0013-concurso-duplicado-e-catalogo.md)).
