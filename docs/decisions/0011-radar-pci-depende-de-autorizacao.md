# 0011 — Radar e busca de provas pela PCI esperam autorização por escrito

**Contexto.** A spec (§4.2) manda usar o servidor MCP público da PCI Concursos
(`https://mcp.pciconcursos.com.br/mcp`) como fonte do Radar: sincronizar uma vez por dia, guardar no banco e mostrar
no site; e (§4.5) procurar provas anteriores com `pesquisar_provas`. Também pede: "leia os termos de uso da PCI e me
avise se algo impedir esse uso".

Lidos em 2026-12-22 (Termos de Uso de 7/11/2026, §4 "Uso do plugin e do servidor MCP"): o uso permitido é
"consulta pessoal e não comercial pelo usuário final" pelas integrações oficiais. É **proibido, salvo autorização
prévia e por escrito**: integrar o servidor MCP a aplicativos, sites, bots, agentes ou serviços de terceiros diferentes
das integrações oficiais; revender, redistribuir, espelhar ou republicar os dados; raspagem ou coleta automatizada em
massa; criar uma base de dados concorrente. O `robots.txt` do site também bloqueia robôs em `/pdf/` e `*.pdf`, e o
MCP não devolve link direto de PDF (só a página da prova).

**Decisão (do dono, 2026-12-22).** Pedir autorização à PCI. Enquanto ela não vier:

- o Radar é construído atrás de uma interface de fonte, como a spec já pedia ("isole a fonte"), com o adaptador da PCI
  escrito e **desligado** por variável de ambiente; sem autorização, o site não chama o MCP;
- a fonte ligada por padrão é o próprio catálogo do site (concursos públicos cadastrados), sem dados de terceiros;
- a busca de provas anteriores não consulta a PCI nem baixa PDF dela; segue o passo 3 da spec: diz qual prova falta,
  como achá-la e abre o envio ali mesmo.

O texto do pedido de autorização fica com o dono (e-mail para contato@pciconcursos.com.br).

**Fontes escolhidas pelo dono (2026-12-22)**, depois de descartada a busca do Google (abaixo):

- **Diário Oficial da União** pelos dados abertos da Imprensa Nacional (INlabs, XML gratuito, exige conta): fonte
  oficial e de domínio público, mas só concursos federais ([setup/inlabs.md](../setup/inlabs.md));
- **catálogo do site + usuários**: quem cadastrou um concurso pode sugerir que ele entre no catálogo; o admin aprova;
- **busca sob demanda**: a IA procura na web na hora e mostra o resultado só a quem pediu, sem guardar
  (`webSearch` em `src/lib/ai`, ligada por `AI_WEB_SEARCH=on`).

**Alternativas descartadas.**

- *Usar mesmo assim:* contraria os termos; a PCI pode bloquear o acesso e há risco jurídico.
- *Só links para a busca no site da PCI:* permitido, mas o Radar ficaria sem dados próprios (filtros, prazos, "vou
  fazer esse"); continua possível como complemento.
- *Raspar as páginas da PCI ou das bancas:* proibido pelos termos e pela própria spec.
- *Busca do Google pelo Gemini ("grounding with Google Search") para alimentar o Radar:* os termos (versão de
  23/3/2026) proíbem guardar os resultados para "create a database" e fazer cache; só permitem mostrá-los, sem
  alteração e com as "Search Suggestions", a quem fez a pergunta. Também não existe no plano gratuito do Gemini 3
  (sonda de 2026-12-22: 429). Serve só para a busca sob demanda, e só no plano pago.
- *API de busca do Google (Custom Search JSON API):* fechada para clientes novos e desligada em 1º/1/2027.

**Consequências.** Quando a autorização chegar, basta ligar a fonte (variável) e conferir os limites que a PCI pedir.
Se ela recusar, a interface aceita outra fonte (outro agregador com API permitida ou cadastro pelos usuários).
