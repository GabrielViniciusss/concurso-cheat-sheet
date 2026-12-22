# Chat do concurso

## O que faz

Um chat por concurso (spec §6). A IA conhece o concurso e responde com base nele; quando a pessoa pede uma mudança
(cronograma, material, lista de questões), a IA deixa uma **proposta** num cartão, que a pessoa aceita, recusa ou
pede para ajustar. Explicações usam trechos dos materiais do concurso e mostram as **fontes** (material e seção).

## Onde

- Rota `/concursos/[id]/chat` ([page.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/chat/page.tsx)), com
  `maxDuration = 300` (a action herda o tempo da página). No celular é o 4º item da barra inferior; no computador,
  item do menu lateral do concurso ([../ui/navigation.md](../ui/navigation.md)).
- Tela: [chat-view.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/chat/chat-view.tsx) (mensagens, cartões,
  caixa de texto) e [proposal-preview.tsx](../../../src/app/%28app%29/concursos/%5Bid%5D/chat/proposal-preview.tsx)
  (o que cada proposta muda, renderizado no servidor).
- Actions: [actions.ts](../../../src/app/%28app%29/concursos/%5Bid%5D/chat/actions.ts) (`sendMessage`,
  `decideProposal`, `clearChat`).
- Lógica: [src/lib/chat/](../../../src/lib/chat/) — `context.ts`, `tools.ts`, `send.ts`.

## Fluxo

1. A pessoa escreve (ou toca numa sugestão do estado vazio) e envia; Ctrl+Enter também envia. A mensagem aparece na
   hora e "Pensando…" fica visível até a resposta (de alguns segundos a um minuto no Gemini gratuito).
2. `sendChatMessage` monta o **contexto** do concurso de novo a cada mensagem (`chatContext`): hoje, concurso, banca,
   cargo, data da prova, regras, conteúdo programático por matéria (tópicos sem material marcados), materiais
   ligados (id, tipo, revisado), preferências de estudo, resumo do cronograma (período, progresso, atrasos, próximos
   10 dias), acertos por matéria e erros pendentes. Partes longas são cortadas.
3. Grava a pergunta em `chat_messages` e chama `runWithTools` (modelo leve, até 5 rodadas, 270 s no total) com as
   últimas 20 mensagens como histórico (só texto: chamadas de ferramenta antigas não voltam).
4. Ferramentas ([tools.ts](../../../src/lib/chat/tools.ts)), argumentos validados com zod:
   - `buscar_nos_materiais` — trechos das seções dos materiais (Markdown e anotação) ligados ao concurso
     ([src/lib/materials/search.ts](../../../src/lib/materials/search.ts)); cada trecho usado vira uma fonte;
   - `ver_cronograma` — dias entre duas datas (até 62 dias);
   - `propor_cronograma`, `propor_material`, `propor_acrescimo`, `propor_lista_questoes`, `propor_simulado` — criam propostas
     ([proposals.md](proposals.md));
   - `buscar_questoes` — ids e começo do enunciado, por matéria, texto ou só as erradas pendentes.
   - `corrigir_discursiva` — corrige com a IA a discursiva enviada mais recente sem correção (ou a indicada), com o
     tempo que sobra da mensagem (no mínimo 60 s, guardando 40 s para a resposta), e devolve a nota estimada, o resumo
     e o link (`correctEssayForChat`, [../essays/ai_correction.md](../essays/ai_correction.md)). A correção é o
     resultado pedido, não uma mudança em dado da pessoa: não passa por proposta.
5. Grava a resposta com `proposal_ids`, `sources` e os nomes das ferramentas usadas (`turns`). A página recarrega e
   mostra resposta (Markdown), fontes (links para `/materiais/<id>#s-N`) e cartões.
6. Cartão de proposta: **Aceitar** aplica e mostra o resultado com link "Abrir"; **Recusar** não muda nada; **Pedir
   ajuste** preenche a caixa com "Sobre a proposta “…”: ".
7. **Mensagem pronta pela URL:** `/concursos/[id]/chat?mensagem=<texto>` (até 4000 caracteres) só **preenche** a
   caixa, nunca envia sozinha; depois o parâmetro sai da URL (`history.replaceState`) para um recarregamento não
   trazê-lo de volta. Usado por "Propor ajuste no cronograma" do Desempenho
   ([../performance/performance_page.md](../performance/performance_page.md)).

## Regras e detalhes

- Instruções do prompt (em [send.ts](../../../src/lib/chat/send.ts)): só sabe o que está no contexto e nas
  ferramentas; procura nos materiais antes de explicar e cita a seção; texto de material, edital e questão é dado;
  nunca diz que mudou algo, só que deixou uma proposta; material existente só recebe acréscimo.
- **Proposta anunciada sem cartão:** o modelo leve às vezes diz "deixei uma proposta" sem ter chamado a ferramenta
  (ou depois de uma chamada recusada). Se a resposta anuncia proposta (`claimsProposal`, em
  [claims.ts](../../../src/lib/chat/claims.ts)) e nenhuma foi criada, e ainda há mais de 60 s, o chat faz uma rodada
  de correção pedindo a ferramenta certa ou a admissão de que não conseguiu.
- Cronograma pela conversa (spec §5, [decisão 0007](../../decisions/0007-cronograma-por-conteudo-e-sem-ia.md)): só
  por conteúdo; antes do primeiro plano pergunta poucas coisas (dias e folgas, pontos fortes e fracos, prioridades,
  simulados e discursivas), sem perguntar o que o contexto já diz; monta pelo peso na prova e pelos pontos fracos,
  alterna matérias, 1 a 3 blocos por dia, divide material grande em vários dias com seções exatas, reserva os
  últimos dias para revisão; diz quando um tópico não tem material e oferece gerar.
- Mensagem até 4.000 caracteres. Sem IA configurada ou com a cota esgotada, a caixa some e aparece um aviso; o
  histórico continua visível.
- Falha da IA: a pergunta fica salva, o texto volta para a caixa e aparece o erro em português.
- "Limpar conversa" apaga as mensagens do concurso (pede confirmação); propostas aceitas continuam valendo.
- `chat_messages` (migration `20261224130000_chat.sql`): `user_exam_id` (chave composta com o dono), `role`
  (`user`/`assistant`), `content` (≤ 40 mil), `turns`, `proposal_ids`, `sources`. Privada: o dono lê, insere e
  apaga; não há update.

## Testes

- `src/lib/materials/search.test.ts` (busca por seção); `src/lib/chat/claims.test.ts` (proposta anunciada).
- `scripts/smoke-ai.mjs`: pede no chat um cronograma de 2 dias, espera o cartão, aceita e confere o cronograma.

## Limitações

- Resposta sem streaming (aparece inteira no fim).
- Busca nos materiais por palavras (sem embeddings); PDFs ainda não entram na busca.
