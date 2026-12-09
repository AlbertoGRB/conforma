# Spec — Conforma · Resumo da manhã

- ID: 013
- Autor (agente): Criador
- Data: 03/12/2026
- Tier: T2 (dado da carteira saindo por e-mail e WhatsApp)
- Status: aprovada pelo Alberto em 03/12/2026 (Portões 1 e 2)
- Branch: resumo-da-manha
- Tamanho: M · complexidade média · paraleliza com a 009 · depende de: 004, 016, 017

## Fase 0 — Kickoff

### Contexto

Princípio 3 da spec 000: "o sistema vai até o contador". Critério 11 do MVP: cada pessoa da equipe recebe o resumo da manhã só com as pendências e os clientes dela.

Peças que já existem:

- `cliente.responsavel_id` e o filtro por responsável nas consultas da 004;
- o Mensageiro (016), com o tipo `resumo_manha`, teto e histórico;
- o modelo de texto `resumo_manha` da redação (017).

### Decisões do Alberto (03/12/2026)

1. **Canais: e-mail, tela e WhatsApp opcional.**
   - O e-mail fica ligado para toda a equipe, e cada pessoa pode desligar.
   - A tela "Resumo de hoje" fica no Conforma.
   - O WhatsApp vale só para quem cadastrar o próprio número e aceitar.
   - Sem a chave do Resend nada sai por e-mail, e o resumo aparece só na tela, como no ambiente de teste de hoje.
2. **Texto: a IA escreve.**
   - A IA redige o texto do resumo pela porta `RedatorIA` da 017 (tipo `resumo_manha`), com as mesmas guardas: só fatos com marcadores e nenhum número que não venha do banco.
   - A lista com os links da fila vem sempre depois do texto, montada pelo sistema.
   - Com a IA desligada, sem chave, no teto ou com o texto recusado, o resumo sai com o texto de reserva da 017 e a mesma lista.
   - Cada resumo gasta 1 texto do teto mensal de 2.000. Um escritório de 6 pessoas usa uns 130 por mês.

## Fase 1 — Spec

### Objetivo

Às 7h30, cada pessoa sabe o que fazer hoje sem abrir o Conforma, e só vê o que é dela.

### Escopo (dentro)

1. **Quem vê o quê.**
   - Cada pessoa recebe os clientes de que é responsável.
   - O dono recebe também os clientes sem responsável, e só ele vê os itens de conta: fim do teste, cobrança e quarentena.
2. **Conteúdo**, sempre com link para a fila certa:
   - pendências novas desde o último resumo, por gravidade, com as 3 causas que mais resolvem ("1 ajuste resolve 6 notas");
   - notas faltando (buraco na numeração) e clientes sem nota no mês, a partir do dia 10;
   - avisos ao cliente que falharam ontem;
   - para o dono: lotes na quarentena e dias que faltam do teste ou da cobrança.
3. **Quando:** dias úteis às 7h30 de Brasília, pelo job `resumo-da-manha` do pg_cron (10h30 UTC, segunda a sexta). Nos feriados nacionais não sai; a regra fica no domínio puro.
4. **Envio.**
   - O worker monta os fatos de cada pessoa, pede o texto à IA (ou usa a reserva) e entrega ao Mensageiro (tipo `resumo_manha`).
   - Escritório, pessoa e dia formam a chave de idempotência (quem é membro de dois escritórios recebe um resumo em cada): rodar duas vezes não manda duas mensagens nem gasta dois textos.
   - Resumo vazio não sai e não chama a IA.
5. **Tela "Resumo de hoje"** (`/resumo`, no menu).
   - Mostra o texto do dia, se ele já saiu, e a lista montada na hora para quem está logado.
   - Abrir a tela não chama a IA.
6. **Preferências da própria pessoa** (Configurações › Resumo da manhã):
   - e-mail ligado ou desligado;
   - WhatsApp com o número dela, confirmado por um código enviado a ele.

   O e-mail traz um link "não quero mais receber", que funciona sem login, com um token de uso único.

### Não-escopo (fora)

- Resumo semanal e resumo para o cliente do escritório.
- Horário escolhido pela pessoa: no MVP fica fixo às 7h30.
- "A Receita mudou a regra" no resumo: é a 018.

### Segurança e LGPD

- O resumo vai só para membro ativo do escritório, e a montagem passa pelas mesmas regras de acesso da tela.
- O conteúdo leva a razão social do cliente e números, nunca CPF, chave de acesso ou XML. A sonda de LGPD do e2e confere.
- O número de WhatsApp da pessoa é dado pessoal, e **só vale depois do código** (revisão de segurança de 03/12/2026):
  - a pessoa informa o número e pede um código; o servidor gera 6 dígitos e os envia pelo WhatsApp do escritório, pelo Mensageiro, para aquele número;
  - só o hash do código vai ao banco (HMAC com o segredo do servidor), vale 10 minutos, admite 5 tentativas e há um código ativo por pessoa: pedir de novo troca o anterior;
  - o texto da mensagem com o código é apagado do histórico assim que o número é confirmado (e, se ninguém confirmar, na limpeza diária);
  - até o código ser digitado o número fica fora das preferências, o canal WhatsApp conta como desligado e o resumo vai por e-mail; trocar o número desconfirma o anterior;
  - se o WhatsApp do escritório não está conectado, a tela diz isso e não deixa ligar;
  - cada pessoa pode pedir 5 códigos por hora, para ninguém usar o pedido para mandar mensagem a números de fora;
  - a escrita do número só passa pela confirmação (função só do servidor); a preferência da pessoa só liga ou desliga o e-mail e retira o número.
  - Base legal: execução do serviço contratado pelo escritório (art. 7º, V da LGPD), com o aceite da própria pessoa, que vale ao digitar o código.
  - Retenção: o número fica enquanto a pessoa não o retira e continua no escritório. Ao retirá-lo ou ao deixar o escritório ele sai do banco, e o pedido de código pendente sai junto. O pedido vencido é apagado em até um dia.
  - só ela lê e altera (RLS);
  - o Mensageiro guarda só o hash e o número mascarado.
- O texto da mensagem segue a retenção do Mensageiro (90 dias).
- Para a IA vão só os fatos já reduzidos, como na 017: o nome do cliente vira marcador, e CNPJ, CPF e chave de acesso não vão. A OpenAI recebe com `store: false`.

### Critérios de aceite

1. Num escritório com dono e dois analistas, cada analista recebe só os clientes dele, e o dono recebe os dele e os sem responsável.
2. Sem nada novo, nenhuma mensagem sai. Rodar a rotina duas vezes no mesmo dia gera uma mensagem por pessoa.
3. Sábado, domingo e feriado nacional não têm resumo.
4. Com o e-mail desligado, ou depois do link de descadastro, a pessoa não recebe, mas a tela `/resumo` continua.
5. A tela e a mensagem mostram os mesmos números, e o e-mail não tem CPF, chave de acesso nem XML.
6. Com a IA desligada, sem chave ou com o texto recusado (número inventado, nome por extenso), o resumo sai com o texto de reserva. O pedido que chega à IA não tem razão social, CNPJ nem CPF.

### Plano de testes (vermelhos antes do código)

- Domínio (`@conforma/dominio/resumo`): dia útil e feriados (inclusive Sexta-feira Santa e 20/11), quem recebe o quê, resumo vazio e o texto final.
- pgTAP: a função de montagem respeita o responsável e o papel, as preferências seguem a RLS, o token de descadastro vale uma vez, e a confirmação do número (hash, validade, 5 tentativas, um código ativo, troca do número).
- Worker: a idempotência por pessoa e dia, a entrega ao Mensageiro, o pulo dos vazios, e a IA falsa (texto aceito, número inventado recusado, fora do ar) caindo na reserva.
- Rotas: `GET /api/v1/resumo`, preferências e descadastro (contrato e acesso).
- e2e: a tela `/resumo` com dois analistas, e a sonda de LGPD no texto.

### Fronteira de arquivos

`packages/dominio/src/resumo/`, `apps/worker/src/resumo/`, `apps/web/app/(logado)/resumo/`, `apps/web/app/(logado)/configuracoes/resumo/`, `apps/web/app/api/v1/resumo/`, `apps/web/app/api/v1/resumo/whatsapp/`, `apps/web/app/descadastro/`, `apps/web/features/resumo/`, `apps/web/shared/contratos/v1-resumo.ts`, `supabase/migrations/2026120320*`, `supabase/testes/90` a `95`, e2e `resumo.spec.ts`. Ajustes pontuais no menu, no manual (019) e no `deploy/teste/README.md` (o job novo). A tela Conexões › IA já diz que a IA escreve o resumo.
