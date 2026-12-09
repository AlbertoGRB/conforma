# Spec — Conforma · Planos, teste grátis e cobrança

- ID: 008
- Autor (agente): Criador
- Data: 24/11/2026
- Tier: T2 (dinheiro)
- Status: proposta, aguarda o Portão 1
- Branch: feat-planos   ·   Worktree: worktrees/conforma/feat-planos
- Tamanho: M · complexidade média · paraleliza com 003, 016 e 017 · depende de: 001

## Fase 0 — Kickoff

### Contexto

O Conforma é vendido por mensalidade, por faixa de CNPJs monitorados. Os planos nascem sem preço: o preço é dado na tabela `plano`, fora do código.

| Plano | CNPJs | Pessoas | O que traz a mais |
|---|---|---|---|
| Essencial | até 20 | 2 | conferência de NF-e, NFC-e e NFS-e; pendências e como corrigir; relatório com a marca |
| Escritório | até 60 | 6 | prévia 2027 por cliente; responsável por cliente |
| Carteira | até 150 | ilimitadas | captura automática, quando lançar; envio do relatório em lote |

O teste dura 14 dias, com o "Raio-X grátis": o escritório sobe um mês de notas e recebe o diagnóstico da carteira. A cobrança é recorrente pelo Asaas, com Pix, boleto e cartão (skill `pagamentos-br`).

### Perguntas e respostas

1. **Quem paga como?**
   - O escritório escolhe o plano.
   - O Conforma cria o cliente e a assinatura no Asaas com `billingType: UNDEFINED`. A pessoa escolhe Pix, boleto ou cartão na fatura hospedada do Asaas.
   - Nenhum dado de cartão passa pelo Conforma.
2. **O que conta como CNPJ monitorado?** Cliente com situação `ativo`. Pausado e arquivado não contam.
3. **E quando passa do limite?**
   - Cadastro manual e convite são recusados com `REGRA_DE_NEGOCIO`, código `LIMITE_DO_PLANO`, e a tela oferece o plano de cima.
   - O cadastro automático da 003 cria o cliente como `pausado`: as notas dele ficam guardadas sem análise, e o painel mostra "N clientes esperando vaga no plano".
4. **Teste grátis:** começa na criação do escritório, com os limites do plano Escritório. Termina sem assinatura? A conta fica só leitura.
5. **Atraso:**
   - Até 7 dias depois do vencimento, tudo funciona, com uma faixa de aviso.
   - Depois disso, a conta fica suspensa em só leitura: nada importa, nada analisa, nada envia, e os dados ficam.
6. **Cancelamento:**
   - Só leitura até o fim do período pago, com exportação liberada.
   - Os dados são apagados 90 dias depois, com aviso por e-mail aos 60 e aos 85 dias.
7. **Troca de plano:**
   - Subir vale na hora para os limites; o valor novo entra na próxima fatura.
   - Descer só é aceito se o uso couber, e vale no ciclo seguinte.
8. **Quem mexe:** só o `dono`. O analista vê o plano e o uso; não vê faturas.

### Riscos

| Risco | Efeito | Resposta |
|---|---|---|
| Webhook falso ou repetido muda a situação | Conta liberada sem pagar | Token do webhook conferido em tempo constante; idempotência pelo `id` do evento; o worker busca a cobrança na API do Asaas antes de mudar qualquer situação: o webhook avisa, não decide |
| Asaas fora do ar | Ninguém assina | Assinar responde "tente de novo em instantes"; a situação só muda por evento confirmado; nada é bloqueado por falha do Asaas |
| Preço ainda não definido | Não dá para cobrar | Preço é dado na tabela `plano`; sem preço, o botão de assinar mostra "preço em definição" e o teste continua |
| Escritório preso em só leitura sem entender | Cancelamento | Faixa clara com o motivo e o botão de pagar; e-mail ao dono em D-3 e D-1 do fim do teste e no primeiro dia de atraso |

### Segurança e LGPD

- **Papéis:** o escritório é cliente do Conforma, que é controlador dos dados de cobrança. O Asaas é operador.
- **O que vai ao Asaas:** CNPJ e nome do escritório e o e-mail de cobrança. Nada de cliente do escritório, nada de nota.
- **Segredos:** a chave da API e o token do webhook ficam só em variável de ambiente (`ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `ASAAS_URL`).
- **Trilha:** assinar, trocar e cancelar ficam em `evento_auditoria` (da 001).

## Fase 1 — Spec  ⏳ [PORTÃO 1: Alberto aprova]

### Objetivo

Que o escritório teste 14 dias de graça, assine sozinho com Pix, boleto ou cartão, e que o Conforma aplique os limites do plano e a situação da conta sem intervenção manual.

### Escopo (dentro)

1. A tabela de planos com preço e limites. Os preços são editados no banco pelo Alberto.
2. O teste de 14 dias a partir da criação do escritório, com a faixa "faltam N dias" na área logada.
3. **Configurações › Plano:**
   - plano atual;
   - uso ("46 de 60 CNPJs");
   - próxima cobrança e forma de pagamento;
   - faturas com link;
   - trocar de plano e cancelar.
4. Escolher o plano: os três cartões do protótipo, com o selo "recomendado" no Escritório.
5. A situação da conta (`teste`, `ativa`, `atrasada`, `suspensa`, `cancelada`) e o efeito de cada uma.
6. Os limites do plano aplicados em criar cliente, reativar cliente, convite e no cadastro automático da 003.
7. O webhook do Asaas com conferência na API, mais um job diário que recalcula as situações pelas datas.
8. E-mails ao dono: fim do teste (D-3 e D-1), fatura vencida, conta suspensa, cancelamento e aviso de exclusão.

### Não-escopo (fora)

- Emitir a NFS-e da mensalidade do Conforma (ver "Decisões").
- Cupom, desconto, plano anual e cobrança por uso.
- Pagamento dentro do Conforma: a fatura é a do Asaas.
- Split ou repasse.

### Segurança da parte

| Parte | Por onde | Proteções |
|---|---|---|
| Telas | `api/v1/plano*` | só `dono` altera; `analista` e `leitura` veem plano e uso; limite `escrita` |
| Webhook | `POST /api/v1/webhooks/asaas` | cabeçalho `asaas-access-token` conferido em tempo constante; idempotência pelo `id` do evento em `evento_asaas`; o evento vai para a fila `cobranca` e responde 200 na hora; corpo até 256 KB; limite `webhook_asaas` (300 por minuto) |
| Worker | fila `cobranca` com `{ eventoId }` | busca a cobrança e a assinatura na API do Asaas e só então atualiza; timeout de 10 s; erro temporário volta para a fila com espera |
| Asaas (saída) | `adapters/asaas/` | timeout de 10 s; chave só no servidor e no worker; nenhuma rota repassa chamada direta |

### Critérios de aceite

1. Escritório novo entra em `teste` por 14 dias com os limites do Escritório. No 15º dia sem assinatura, fica só leitura.
2. Assinar abre a fatura do Asaas (sandbox). A confirmação do pagamento leva a conta a `ativa` sem ação manual.
3. Webhook com token errado responde 401 e não muda nada. O mesmo evento duas vezes muda a conta uma vez só.
4. Webhook dizendo "pago" para cobrança que a API do Asaas diz "pendente" não libera a conta.
5. Passar do limite de CNPJs:
   - o cadastro manual é recusado com `LIMITE_DO_PLANO`;
   - o automático da 003 cria o cliente pausado.
6. Vencida há 8 dias, a conta fica `suspensa`: importar, analisar e enviar respondem `REGRA_DE_NEGOCIO`, código `CONTA_SUSPENSA`, e ler continua funcionando.
7. Descer de plano com uso acima do novo limite é recusado com a contagem do que sobra.
8. O analista não vê faturas, e a pessoa com papel `leitura` não troca plano.
9. Isolamento: RLS em todas as tabelas novas.

### Contratos congelados

**Banco**

```sql
create type situacao_conta    as enum ('teste', 'ativa', 'atrasada', 'suspensa', 'cancelada');
create type situacao_cobranca as enum ('pendente', 'paga', 'vencida', 'estornada', 'cancelada');

plano       (codigo text pk check (codigo in ('essencial', 'escritorio', 'carteira')), nome text,
             limite_cnpjs int not null, limite_pessoas int null, preco_centavos int null,
             recursos text[] not null, ordem int, ativo bool default true)
assinatura  (escritorio_id uuid pk fk, plano text fk, situacao situacao_conta, teste_ate timestamptz,
             plano_proximo text null, asaas_cliente_id text null, asaas_assinatura_id text null,
             proximo_vencimento date null, cancelada_em timestamptz null, apagar_em timestamptz null,
             atualizada_em timestamptz)
cobranca    (id uuid pk, escritorio_id uuid fk, asaas_id text unique, valor_centavos int, vencimento date,
             situacao situacao_cobranca, forma text null, link_fatura text, paga_em timestamptz null)
evento_asaas(id text pk, tipo text, recebido_em timestamptz, processado_em timestamptz null, erro text null)
```

- `privado.situacao_da_conta(escritorio)` devolve a situação.
- `privado.cabe_no_plano(escritorio, o_que text)`, com `o_que` em `'cnpj'` ou `'pessoa'`, devolve um booleano e é usada pelas rotas, pela 003 e pelo convite.

**Domínio** (`@conforma/dominio/plano`, puro)

```ts
type SituacaoConta = "teste" | "ativa" | "atrasada" | "suspensa" | "cancelada";
situacaoPelaData(a: { situacao: SituacaoConta; testeAte: Date; vencimentoAberto: Date | null; canceladaEm: Date | null }, hoje: Date): SituacaoConta
podeEscrever(s: SituacaoConta): boolean          // teste, ativa, atrasada
cabeNoPlano(uso: { cnpjs: number; pessoas: number }, plano: { limiteCnpjs: number; limitePessoas: number | null }, o: "cnpj" | "pessoa"): boolean
podeDescer(uso, planoNovo): { pode: boolean; sobram: { cnpjs: number; pessoas: number } }
```

**API** (contrato em `apps/web/shared/contratos/v1-plano.ts`)

```
GET    /api/v1/plano               → { conta: { situacao, testeAte, proximoVencimento, planoProximo }, plano, uso: { cnpjs, pessoas }, planos: Plano[] }
POST   /api/v1/plano/assinar       → 201 { faturaUrl }        (dono; corpo { plano })
PATCH  /api/v1/plano               → 200 conta                (dono; corpo { plano })
POST   /api/v1/plano/cancelar      → 200 conta                (dono; corpo { motivo? })
GET    /api/v1/plano/cobrancas     → lista de Cobranca        (dono)
POST   /api/v1/webhooks/asaas      → 200
```

**Escrita bloqueada:** `definirRota` ganha a opção `exigeContaAtiva` (padrão `true` em método que altera dado). Com a conta `suspensa` ou `cancelada`, responde 422 `CONTA_SUSPENSA`. As rotas de plano, sessão e exportação usam `false`.

### Testes esperados

- **Domínio:** a tabela de situações por data (teste vencido, atraso de 7 e 8 dias, cancelada antes e depois do período pago), `cabeNoPlano` e `podeDescer`.
- **Adaptador Asaas:** respostas gravadas do sandbox para criar cliente, criar assinatura, buscar cobrança, timeout e erro 4xx.
- **Webhook:** token errado, evento repetido, "pago" desmentido pela API e evento de assinatura desconhecida.
- **Rotas:** papel, `exigeContaAtiva` com conta suspensa e `LIMITE_DO_PLANO`.
- **pgTAP:** isolamento; só o dono lê `cobranca`; `cabe_no_plano`.
- **e2e:** assinar no sandbox (manual, com a conta de teste do Alberto) e a faixa do teste.

### Fronteira de arquivos

- `packages/dominio/src/plano/**`
- `apps/web/adapters/asaas/**`, `apps/web/app/api/v1/plano/**`, `apps/web/app/api/v1/webhooks/asaas/**` e `apps/web/shared/contratos/v1-plano.ts`
- `apps/web/features/plano/**` e `apps/web/app/(app)/configuracoes/plano/**`
- `apps/worker/src/cobranca/**`
- `supabase/migrations/*_planos.sql` e `supabase/tests/planos_*.sql`
- Pontos de contato pequenos, listados no PR:
  - a opção `exigeContaAtiva` em `apps/web/server/definir-rota.ts`;
  - a checagem de limite nas rotas de clientes e convites (001);
  - o cadastro automático (003).

### Decisões para o Alberto

1. Conta do Asaas: sandbox agora, produção antes do primeiro cliente.
2. Preços dos três planos.
3. Emitir a NFS-e da mensalidade pelo Asaas, que exige configurar o município da empresa do Alberto. Proposta: fora do MVP, emitida à mão no começo.
4. Tolerância de atraso: proposta de 7 dias.

## Fase 3 — Plano + TDD  ⏳ [PORTÃO 2: Alberto aprova]

| # | Passo | Teste vermelho primeiro | Quem |
|---|---|---|---|
| 1 | Domínio do plano e da situação | tabela de datas, limites, descer de plano | dev-backend |
| 2 | Banco: quatro tabelas, funções, RLS e seed dos três planos sem preço | pgTAP | banco-supabase |
| 3 | Adaptador Asaas, rotas, webhook e worker da fila `cobranca` | respostas gravadas, token, repetição, desmentido | dev-backend |
| 4 | `exigeContaAtiva` e limites nas rotas de 001 e 003 | contrato das rotas | dev-backend |
| 5 | Telas: Plano, Escolher plano, faixas de teste, atraso e suspensão | componente e axe | dev-frontend |
| 6 | e2e no sandbox | assinar e confirmar | qa-e2e |
