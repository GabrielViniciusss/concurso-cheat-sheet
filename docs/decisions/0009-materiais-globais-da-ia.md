# 0009 — Materiais gerados pela IA sobre assuntos comuns ficam globais

**Contexto.** A spec (§4.4) diz "material privado por padrão". O uso principal do site, segundo o dono
(2026-12-21), é: a IA lê o edital, separa os conteúdos, gera os materiais em Markdown e monta o cronograma
interativo. Muitos assuntos se repetem entre concursos (crase, SQL, licitações…), e gerar o mesmo material para
cada pessoa gasta cota e dá resultados diferentes para o mesmo assunto.

**Decisão (do dono).**

- Material **gerado pela IA a partir de um assunto da lista comum** (o "Assunto" compartilhado da spec §3) vira
  **global** na hora, como o edital lido uma vez. Quem pede o mesmo assunto depois reaproveita o global, sem gastar
  cota. Global é só leitura para todos; para mudar o texto, a pessoa faz uma **cópia própria** (a cópia adaptada da
  §4.4, que guarda a origem).
- Material **escrito pelo usuário** continua privado, como na spec.
- **Acréscimos a um global** podem ser pedidos por usuários e pela própria IA (por exemplo, quando uma regra ou lei
  muda). O pedido não muda o global na hora: vira uma **solicitação** que o administrador aprova, como as correções
  ao catálogo (spec §2). O acréscimo segue o modo "apenas adicione", conferido em código.
  *Interpretação do agente:* o dono disse "usuários podem solicitar acréscimos, bem como uma iteração da IA pode
  solicitar acréscimo"; "solicitar" foi lido como pedido que passa pelo administrador. Se não for isso, mude aqui.

**Alternativas descartadas.**

- *Global só com aprovação do administrador antes de publicar:* mais controle, mas trava o fluxo principal (ler
  edital → gerar materiais → cronograma) esperando o administrador.
- *Qualquer usuário publica qualquer material:* sem controle de qualidade nem de direitos autorais de texto colado.

**Consequências.**

- Enquanto a IA for o Gemini gratuito ([0008](0008-gemini-provisorio.md)), o Google pode usar o que é enviado: o
  material global gerado parte só de nomes de tópicos e do edital (público), nunca de texto do usuário.
- Material global leva sempre a marca "gerado por IA, não revisado" até o administrador revisar.
