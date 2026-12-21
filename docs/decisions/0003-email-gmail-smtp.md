# 0003 — E-mail de Auth pelo SMTP do Gmail

**Contexto.** Sem SMTP próprio, o Supabase só envia e-mail para membros da equipe do projeto, 2 por hora: os amigos
do dono não receberiam a confirmação de cadastro.

**Decisão.** Uma conta Gmail do projeto com senha de app, configurada no painel do Supabase.

**Por quê.** Grátis, sem precisar de domínio, cerca de 500 e-mails/dia, suficiente para o uso inicial.

**Alternativas descartadas.** Resend ou serviço transacional parecido: entrega melhor, mas exige domínio próprio.

**Consequências.** Os primeiros e-mails caem no spam. Rever quando houver domínio ou mais usuários. A senha de app
fica só no painel do Supabase, nunca no repositório nem no `.env.local`.
