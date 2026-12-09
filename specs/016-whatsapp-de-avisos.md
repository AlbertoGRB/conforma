# Spec — Conforma · WhatsApp de avisos do escritório

- ID: 016
- Autor (agente): Criador
- Data: 24/11/2026
- Tier: T2
- Status: proposta, aguarda o Portão 1
- Branch: feat-whatsapp   ·   Worktree: worktrees/conforma/feat-whatsapp
- Tamanho: M · complexidade média · paraleliza com 003, 008 e 017 · depende de: 001

## Fase 0 — Kickoff

### Contexto

Os avisos ao cliente (006), o resumo da manhã (013) e o pedido de notas (003) saem pelo WhatsApp do próprio escritório.

O número é conectado por QR code e usado só para avisos: separado do atendimento, só envia. Quem responde recebe uma mensagem automática com o canal de atendimento do escritório. Com o número fora do ar, o aviso sai por e-mail e o escritório é avisado.

A 016 entrega também o **Mensageiro**: a fila única de saída que decide o canal (WhatsApp ou e-mail), respeita teto e intervalo e guarda o histórico. As outras features só enfileiram.

### Perguntas e respostas

1. **Que API de WhatsApp?**
   - Evolution API v2 (Apache 2.0), hospedada pelo Conforma no Railway, sem domínio público e só na rede privada.
   - Cada escritório é uma instância, com nome aleatório.
   - A API oficial (Cloud API da Meta) fica como plano B atrás da mesma porta.
2. **Por que número dedicado?**
   - A API por QR não é oficial, e o número pode ser bloqueado.
   - Com um número só de avisos, o atendimento do escritório nunca cai junto.
   - A conexão exige a confirmação "este número é só para avisos".
3. **Como não parecer spam?**
   - Envio só para contatos cadastrados do cliente com `recebeAvisos` e para a própria equipe.
   - Intervalo aleatório de 20 a 45 s entre mensagens do mesmo número.
   - Teto diário de 150 mensagens por número; o dono pode baixar.
   - Janela de envio das 8h às 20h, no fuso do escritório.
   - A mesma mensagem não vai duas vezes ao mesmo contato em 24 h.
4. **Fora da janela ou acima do teto?** A mensagem espera a próxima janela. Aviso urgente não existe no MVP.
5. **Resposta do cliente:**
   - Recebe a resposta automática, uma vez por contato a cada 24 h, com o texto e o canal de atendimento que o escritório configurou.
   - O conteúdo recebido não é guardado.
6. **Queda:**
   - Instância desconectada, ou envio com falha permanente: a mensagem cai para o e-mail do contato, se houver.
   - O dono e o responsável recebem o alerta "WhatsApp de avisos desconectado" por e-mail e na faixa da área logada, no máximo uma vez a cada 6 h.

### Riscos

| Risco | Efeito | Resposta |
|---|---|---|
| Número bloqueado pela Meta | Avisos param | Número dedicado; teto, intervalo e janela; só contatos cadastrados; queda detectada e e-mail como reserva |
| Evolution API muda ou quebra | Envio para | Porta `CanalWhatsApp` com teste de contrato; imagem fixada por digest; Cloud API como plano B |
| Sessão do WhatsApp vazada | Alguém envia em nome do escritório | Evolution só na rede privada; chave global só no servidor e no worker; token por instância cifrado no Vault do Supabase |
| Webhook falso | Situação errada ou resposta automática em massa | Segredo por instância no cabeçalho, conferido em tempo constante; resposta automática com teto próprio |

### Segurança e LGPD

- **Papéis:**
  - nome e telefone dos contatos do cliente são dado pessoal do escritório, que é o controlador;
  - o Conforma é operador;
  - a Meta (WhatsApp) entra na lista de suboperadores do DPA.
- **O que a mensagem nunca leva:** CPF, dado de saúde e chave de acesso inteira. Leva número da nota, contagem e orientação.
- **Histórico:**
  - guarda o destinatário mascarado (`+55 11 9••••-1234`), um hash para deduplicar, a hora e a situação;
  - o texto fica 90 dias e depois é apagado.
- **Resposta do cliente:** a mensagem recebida não é guardada. Fica só o registro "resposta automática enviada", com o número mascarado.
- **Log:** sem telefone, sem texto da mensagem.

## Fase 1 — Spec  ⏳ [PORTÃO 1: Alberto aprova]

### Objetivo

Que o escritório conecte um número só de avisos em um minuto, e que todo aviso do Conforma saia por ele com teto, intervalo e reserva por e-mail, sem risco para o WhatsApp de atendimento.

### Escopo (dentro)

1. **Conexões › WhatsApp de avisos:**
   - confirmação do número dedicado;
   - QR code que se renova sozinho;
   - situação (desconectado, aguardando leitura, conectado, caiu);
   - número mascarado;
   - desconectar.
2. **Configurar:**
   - teto diário (até 150);
   - janela de envio;
   - texto da resposta automática;
   - canal de atendimento (telefone ou link);
   - mensagem de teste para um número digitado pelo dono, até 3 por dia.
3. **Mensageiro** (fila `mensagens` no worker):
   - escolhe o canal pela preferência do contato e pela situação do número;
   - aplica intervalo, teto, janela e deduplicação;
   - quando precisa, cai para o e-mail.
4. **Histórico de envios:** canal, tipo, destinatário mascarado, situação (na fila, enviada, entregue, lida, falhou, caiu para e-mail) e hora, com filtros.
5. **Resposta automática** às mensagens recebidas.
6. **Alerta de queda** por e-mail e na faixa da área logada.

### Não-escopo (fora)

- Receber e tratar resposta do cliente (spec 000).
- Mensagem com anexo; o PDF do relatório vai como link na 007.
- Envio em massa, campanha e lista de transmissão.
- A Cloud API oficial: só a porta fica pronta para ela.

### Segurança da parte

| Parte | Por onde | Proteções |
|---|---|---|
| Telas | `api/v1/whatsapp*` e `api/v1/mensagens` | conectar, desconectar e configurar: só `dono`; histórico: `dono` e `analista`; limite `escrita`; teste com limite `whatsapp_teste` (3 por dia por escritório) |
| Webhook | `POST /api/v1/webhooks/whatsapp/{instancia}` | cabeçalho `x-conforma-token` com segredo por instância, em tempo constante; idempotência pelo ID do evento; corpo até 256 KB; limite `webhook_whatsapp` (600 por minuto); a resposta automática tem teto de 200 por dia por instância |
| Worker | filas `mensagens` com `{ mensagemId }` e `whatsapp_eventos` | o envio só sai do worker; o web nunca envia direto |
| Evolution API | `adapters/evolution/` | só rede privada do Railway; `EVOLUTION_URL` e `EVOLUTION_API_KEY` só no servidor e no worker; timeout de 10 s; imagem fixada por digest |

### Critérios de aceite

1. O dono só conecta depois de confirmar que o número é dedicado. O QR aparece, se renova, e a situação vira "conectado" ao ler.
2. **Mensagem entre contatos:**
   - dez mensagens para dez contatos saem com 20 a 45 s entre uma e outra;
   - a 151ª do dia espera o dia seguinte;
   - às 20h01 espera as 8h.
3. A mesma mensagem para o mesmo contato em 24 h sai uma vez só.
4. Com o número desconectado, o aviso sai por e-mail, o histórico mostra "caiu para e-mail" e o dono recebe o alerta uma vez só em 6 h.
5. O cliente que responde recebe a resposta automática uma vez em 24 h, e o texto dele não fica guardado.
6. Webhook com token errado responde 401 e não muda nada.
7. Nenhuma linha de log contém telefone ou texto da mensagem (sonda).
8. Contato com `recebeAvisos = false` nunca recebe nada.
9. Isolamento: RLS nas tabelas novas.

### Contratos congelados

**Banco**

```sql
create type situacao_whatsapp as enum ('desconectado', 'aguardando_qr', 'conectado', 'caiu');
create type canal_mensagem    as enum ('whatsapp', 'email');
create type tipo_mensagem     as enum ('aviso_cliente', 'resumo_manha', 'pedido_notas', 'alerta', 'teste');
create type situacao_mensagem as enum ('na_fila', 'enviada', 'entregue', 'lida', 'falhou', 'caiu_para_email', 'descartada');

whatsapp_escritorio (escritorio_id uuid pk fk, instancia text unique, situacao situacao_whatsapp,
                     numero_mascarado text null, segredo_id uuid null,   -- id no Vault
                     confirmou_dedicado_em timestamptz null, teto_diario int default 150 check (teto_diario between 1 and 150),
                     janela_inicio time default '08:00', janela_fim time default '20:00',
                     resposta_automatica text not null, canal_atendimento text null,
                     caiu_em timestamptz null, alertado_em timestamptz null, atualizado_em timestamptz)
mensagem            (id uuid pk, escritorio_id uuid fk, tipo tipo_mensagem, canal canal_mensagem null,
                     contato_id uuid null fk, membro_usuario_id uuid null, destino_mascarado text,
                     destino_hash bytea, chave_deduplicacao text, assunto text null, texto text null,
                     situacao situacao_mensagem, erro text null, agendada_para timestamptz,
                     criada_em timestamptz, enviada_em timestamptz null, texto_apagado_em timestamptz null)
```

- Cron: `apagar_texto_mensagem` (diário, mais de 90 dias) e `conferir_whatsapp` (a cada 5 min, situação das instâncias).

**Mensageiro** (`@conforma/dominio/mensagem`, puro, e a porta)

```ts
type MensagemNova = {
  escritorioId: string;
  tipo: "aviso_cliente" | "resumo_manha" | "pedido_notas" | "alerta" | "teste";
  destino: { contatoId: string } | { membroUsuarioId: string } | { telefoneTeste: string };
  preferencia: "whatsapp" | "email" | "auto";
  assunto: string;            // para o e-mail
  texto: string;              // já com os valores preenchidos; sem CPF, saúde ou chave inteira
  chaveDeduplicacao: string;
};
interface Mensageiro { enfileirar(m: MensagemNova): Promise<{ mensagemId: string }> }

proximoHorario(agora: Date, cfg: { janelaInicio; janelaFim; fuso }, enviadasHoje: number, teto: number, ultimoEnvio: Date | null): Date
escolherCanal(contato: { telefone: string | null; email: string | null; canalPreferido: "whatsapp" | "email" | null },
              whatsapp: "conectado" | "outro", preferencia): "whatsapp" | "email" | null
mascararTelefone(e164: string): string
```

**Porta do canal**

```ts
interface CanalWhatsApp {
  criarInstancia(nome: string, webhook: { url: string; segredo: string }): Promise<{ token: string }>;
  qrCode(instancia: string): Promise<{ qr: string; expiraEm: string } | { conectado: true }>;
  situacao(instancia: string): Promise<"conectado" | "desconectado" | "aguardando_qr">;
  enviarTexto(instancia: string, telefoneE164: string, texto: string): Promise<{ idMensagem: string }>;
  desconectar(instancia: string): Promise<void>;
}
```

**API** (contrato em `apps/web/shared/contratos/v1-whatsapp.ts`)

```
GET    /api/v1/whatsapp                 → { situacao, numeroMascarado, tetoDiario, janela, respostaAutomatica, canalAtendimento, enviadasHoje }
POST   /api/v1/whatsapp/conectar        → 202 { qr, expiraEm }     (dono; corpo { confirmoNumeroDedicado: true })
GET    /api/v1/whatsapp/qr              → { qr, expiraEm } | { situacao: "conectado" }
PATCH  /api/v1/whatsapp                 → 200                      (dono)
DELETE /api/v1/whatsapp                 → 204                      (dono)
POST   /api/v1/whatsapp/teste           → 202                      (dono; corpo { telefone })
GET    /api/v1/mensagens?canal&situacao&tipo&pagina → lista de MensagemHistorico
POST   /api/v1/webhooks/whatsapp/{instancia} → 200
```

### Testes esperados

- **Domínio:** `proximoHorario` (intervalo, teto, janela, virada de dia e fuso), `escolherCanal` (as combinações) e `mascararTelefone`.
- **Adaptador Evolution:** respostas gravadas de criar, QR, situação, enviar, desconectar, timeout e 401.
- **Worker:**
  - dez mensagens com intervalo;
  - teto e janela;
  - deduplicação;
  - queda para e-mail;
  - alerta uma vez em 6 h;
  - sonda de log.
- **Webhook:** token errado, evento repetido, teto da resposta automática e mensagem recebida não gravada.
- **pgTAP:** isolamento; `teto_diario` acima de 150 é recusado.
- **e2e:** conectar com um número de teste (manual) e o histórico.

### Fronteira de arquivos

- `packages/dominio/src/mensagem/**`
- `apps/web/adapters/evolution/**`, `apps/web/app/api/v1/{whatsapp,mensagens}/**`, `apps/web/app/api/v1/webhooks/whatsapp/**` e `apps/web/shared/contratos/v1-whatsapp.ts`
- `apps/web/features/whatsapp/**` e a parte do WhatsApp em `apps/web/features/conexoes/**`
- `apps/worker/src/mensagens/**`
- `deploy/whatsapp/` (imagem da Evolution fixada por digest e `railway.json`)
- `supabase/migrations/*_whatsapp.sql` e `supabase/tests/whatsapp_*.sql`

### Decisões para o Alberto

1. Subir a Evolution API como serviço no Railway, com o Postgres dela. É custo novo, pequeno.
2. Um número de teste para a prova da conexão.
3. Teto padrão (150 por dia) e janela (8h às 20h).

## Fase 3 — Plano + TDD  ⏳ [PORTÃO 2: Alberto aprova]

| # | Passo | Teste vermelho primeiro | Quem |
|---|---|---|---|
| 1 | Domínio do Mensageiro | horário, canal, máscara | dev-backend |
| 2 | Banco: duas tabelas, Vault, cron, RLS | pgTAP | banco-supabase |
| 3 | Adaptador Evolution e `deploy/whatsapp` (compose local) | respostas gravadas, contrato com a Evolution local | dev-backend |
| 4 | Worker: fila `mensagens`, queda, alerta, resposta automática | intervalo, teto, janela, queda, sonda | dev-backend |
| 5 | Rotas e webhook | papel, token, repetição | dev-backend |
| 6 | Telas: Conexões › WhatsApp e Histórico | componente e axe | dev-frontend |
| 7 | e2e com número de teste | conectar e enviar | qa-e2e |
