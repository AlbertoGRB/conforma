# Spec — Conforma · Entrada de notas

- ID: 003
- Autor (agente): Criador
- Data: 24/11/2026
- Tier: T2
- Status: proposta, aguarda o Portão 1
- Branch: feat-entrada-notas   ·   Worktree: worktrees/conforma/feat-entrada-notas
- Tamanho: XL · complexidade alta · paraleliza por dentro (leitor ∥ banco; telas ∥ worker depois do contrato) · depende de: 001

## Fase 0 — Kickoff

### Contexto

As notas do mês chegam ao Conforma por três portas:

- **upload** da equipe, em ZIP ou XML soltos e com clientes misturados;
- **e-mail de entrada** do escritório: o ERP ou o cliente encaminha e a nota entra sozinha;
- **link de envio:** o cliente manda as notas sem login.

As três caem no mesmo caminho: arquivo → quarentena ou nota lida → cliente certo → fila da análise (004). A 003 entrega a nota lida e separada; quem confere é a 004.

### Perguntas e respostas

1. **Por onde passa o arquivo grande?**
   - O upload vai direto para o Storage privado, por uma URL assinada de uso único criada pela `api/v1`.
   - O ZIP de 100 MB não atravessa o Next. Quem abre é o worker.
2. **Como achar o cliente?**
   - Pelo CNPJ do emitente: `emit/CNPJ` na NF-e e NFC-e, `prest/CNPJ` na NFS-e.
   - No upload da equipe, CNPJ novo vira cliente novo (`origem = 'xml'`), preenchido pela consulta de CNPJ da 001.
   - No e-mail e no link, CNPJ fora da carteira vai para a quarentena.
3. **Duplicada?**
   - A chave de acesso é única por escritório.
   - A segunda cópia conta como "duplicada" no resumo e não gera análise nova.
4. **Assinatura digital?**
   - O leitor confere a XMLDSig: o digest e a assinatura com o certificado que vem no próprio XML.
   - Na NF-e e na NFC-e, o CNPJ do certificado tem de bater com a raiz do CNPJ do emitente.
   - Na NFS-e nacional, quem assina o `infNFSe` é o ambiente nacional. A exploração confere com as amostras oficiais quem assina e fixa a regra antes do código.
   - **No upload,** a assinatura é registrada e não bloqueia: a equipe é confiável, e ERP exporta XML sem assinatura.
   - **No e-mail e no link,** assinatura inválida ou ausente vai para a quarentena.
5. **Cadeia ICP-Brasil?** Decisão do Alberto (ver "Decisões"). Proposta:
   - no MVP, conferir integridade mais CNPJ do certificado;
   - a cadeia até a raiz ICP-Brasil entra com a 010 (certificado A1), que já precisa das raízes.
6. **Provedor do e-mail de entrada?** Decisão do Alberto, porque exige conta e domínio.
   - O Conforma depende só de uma porta `CaixaDeEntrada` e de um webhook com HMAC. Trocar de provedor é escrever um adaptador.
   - Proposta: Cloudflare Email Routing com um Email Worker que repassa o e-mail cru ao webhook, assinado. É grátis, mas exige o domínio na Cloudflare.
   - Alternativa paga: Postmark Inbound.
7. **Endereço:**
   - Cada escritório recebe `<apelido>@notas.<dominio>`. O apelido sai do nome, mais 4 caracteres aleatórios, para não ser adivinhável.
   - O dono troca o apelido quando quiser, e o antigo para de aceitar na hora.
8. **Retenção:**
   - O XML bruto fica 90 dias; o dono pode reduzir para 60 ou 30.
   - A nota lida fica, sem CPF, para a reanálise com versão nova do motor.

### Riscos

| Risco | Efeito | Resposta |
|---|---|---|
| ZIP bomba ou ZIP com milhares de arquivos | Worker cai ou trava | Limites ao abrir: 5.000 entradas, 500 MB descompactados, razão 100:1, 5 MB por XML, um nível de ZIP dentro de ZIP; o lote falha com motivo e o worker segue |
| XML com entidade externa (XXE) ou DTD | Leitura de arquivo ou rede do servidor | Parser sem DTD e sem entidade; XML com `<!DOCTYPE` vai para "fora do leiaute" |
| E-mail de entrada vira caixa de spam | Quarentena poluída | Só anexo `.xml` e `.zip` é lido; o corpo do e-mail é descartado; limite por escritório; remetente guardado mascarado |
| XML falso pelo e-mail ou pelo link | Pendência falsa na carteira | Assinatura válida e CNPJ da carteira (ou do cliente do link); o resto vai para a quarentena |
| NFS-e de saúde com nome de paciente no texto livre | Dado sensível guardado além do XML | A nota lida não guarda `xDescServ` nem nenhum texto livre da NFS-e; guarda NBS e `cTribNac` |
| Cliente com muitas notas no mês | Lote lento | Leitura em fluxo, sem carregar o ZIP inteiro na memória; meta de 5.000 notas em até 60 s no worker |

### Segurança e LGPD

- **Natureza do dado:** todo XML é tratado como potencialmente sensível (art. 11), conforme a spec 000.
- **Armazenamento:**
  - Storage privado, bucket `entrada`, caminho `<escritorio>/<lote>/<arquivo>`;
  - só o worker lê e escreve, com `service_role`;
  - a URL assinada de upload vale para um caminho só e não sobrescreve arquivo. O Supabase fixa a validade dela em 2 horas, sem opção de encurtar; os 10 minutos valem para a tela (`expiraEm`) e o lote só segue para a fila uma vez, com `lote_enviado`.
- **Nota lida:**
  - guarda emitente, itens e valores;
  - do destinatário, só tipo, UF e município, nunca CPF;
  - descrição de produto da NF-e fica, porque é usada pela 015. Texto livre da NFS-e não fica.
- **Log:** nunca contém XML, CPF, e-mail do remetente nem chave de acesso inteira. A chave aparece como `…` mais os 6 últimos dígitos.
- **Link de envio:**
  - token de 32 bytes, guardado só o hash;
  - a página mostra só o nome e o logo do escritório;
  - aceita arquivo, não mostra nota nenhuma e expira.
- **Trilha:** quem baixou o XML de uma nota fica em `evento_auditoria` (da 001).

## Fase 1 — Spec  ⏳ [PORTÃO 1: Alberto aprova]

### Objetivo

Que as notas do mês cheguem por três portas sem o escritório digitar nada, e saiam lidas, separadas por cliente, sem duplicadas e prontas para a análise.

### Escopo (dentro)

1. **Importar notas (upload).**
   - ZIP ou XML soltos, até 100 MB e 5.000 arquivos por envio, com clientes misturados.
   - O lote mostra o progresso.
   - O resumo traz: lidas, duplicadas, não é nota, fora do leiaute, clientes novos, quarentena e notas recebidas (Fase 2).
2. **Leitor.**
   - Documentos cobertos:
     - NF-e (55) e NFC-e (65) no leiaute 4.00 com o grupo `IBSCBS`;
     - NFS-e nacional com `IBSCBS`;
     - `procNFe` e `nfeProc` com protocolo.
   - Evento de cancelamento (`procEventoNFe`, `tpEvento` 110111) marca a nota como cancelada.
   - Nota com emissão anterior a 2026 fica "fora da reforma".
   - Nota em que o CNPJ da carteira só aparece como destinatário fica "nota recebida": é guardada para a 011 e não é analisada.
3. **Roteamento** pelo CNPJ do emitente e **cadastro automático** no upload.
4. **Deduplicação** pela chave de acesso.
5. **Quarentena.**
   - Fica em Configurações › Conexões, com o motivo de cada arquivo.
   - Dono e analista liberam ou descartam.
   - Liberar uma nota de CNPJ fora da carteira cadastra o cliente.
6. **E-mail de entrada.**
   - Endereço por escritório, liga e desliga, troca de apelido.
   - Lê XML e ZIP anexos.
   - Mostra quantas notas do mês chegaram por ali.
7. **Link de envio.**
   - Por cliente, criado por dono ou analista, com validade de 5, 10 ou 30 dias. Pode ser revogado.
   - Página pública sem login, com Turnstile.
   - Limites: até 20 MB por envio e 500 arquivos por link por dia.
   - O cliente vê só "recebemos N arquivos".
8. **Pedido automático.**
   - No dia escolhido (padrão: dia 3), o Conforma manda o link por e-mail aos contatos com `recebeAvisos`, nos clientes que ainda não mandaram nota do mês anterior.
   - O WhatsApp entra quando a 016 chegar.
9. **Retenção:** um job diário apaga o XML vencido do Storage e marca `xml_apagado_em`.
10. **Fila:** cada nota nova lida vira uma mensagem `analisar_nota` na fila `analises`, consumida pela 004. Até a 004 chegar, as mensagens esperam.

### Não-escopo (fora)

- Conferir a nota (004).
- Captura com certificado A1 (010).
- Analisar nota recebida (011).
- CT-e, BP-e e NF3e.
- Responder o e-mail de entrada.
- Ler PDF ou imagem de nota.

### Segurança da parte

| Parte | Por onde | Proteções |
|---|---|---|
| Upload da equipe | `POST /api/v1/lotes` → URL assinada → `POST /api/v1/lotes/{id}/enviado` | papel `dono` ou `analista`; limite `lote` (30 por hora por escritório); URL para um caminho só (2 h, fixo no Supabase; a tela anuncia 10 min), até 100 MB, tipo `application/zip` ou `text/xml` |
| Link de envio | `GET` e `POST /api/v1/publico/envios/{token}` (multipart) | limite `envio_ip` (20 por hora por IP) e `envio_link` (500 arquivos por dia); Turnstile no cabeçalho `X-Turnstile`, conferido antes de ler o corpo; o multipart só leva arquivos; corpo até 20 MB; resposta igual para token vencido, revogado ou inexistente ("link indisponível") |
| E-mail de entrada | `POST /api/v1/webhooks/email` | HMAC-SHA256 do corpo com segredo próprio, carimbo de tempo de ±5 min, idempotência pelo `Message-ID`, corpo até 25 MB, 2xx em erro permanente; limite `webhook_email` (600 por minuto) |
| Worker | fila `lotes` com `{ loteId, idRequisicao }`, validada por Zod | limites do ZIP, parser sem DTD, tempo máximo por lote (5 min), erro de um arquivo não derruba o lote |
| Storage | bucket privado `entrada` | só `service_role` (worker) lê; a pessoa baixa o XML por URL assinada de 60 s, registrada na trilha |

As regras novas de limite entram em `apps/web/server/limites.ts`.

### Critérios de aceite

1. **Upload misturado:**
   - um ZIP com notas de 10 clientes, 3 duplicadas, 1 PDF e 1 CNPJ novo gera o resumo certo;
   - o CNPJ novo vira cliente com `origem = 'xml'` e dados da consulta.
2. **Duplicada:** a mesma chave enviada duas vezes, por portas diferentes, vira uma nota só.
3. **E-mail de entrada:**
   - XML assinado de cliente da carteira aparece lido sem nenhuma ação;
   - assinatura adulterada vai para a quarentena;
   - CNPJ fora da carteira vai para a quarentena.
4. **Link de envio:**
   - o cliente envia sem login;
   - link vencido ou revogado responde "link indisponível";
   - XML de outro CNPJ vai para a quarentena com o motivo `cnpj_de_outro_cliente`.
5. **Cancelamento:** o evento marca a nota como cancelada, venha antes ou depois da nota.
6. **Retenção:** o XML vencido some do Storage, e a nota lida fica.
7. **Ataques:** ZIP bomba, XML com DTD e XML de 6 MB são recusados com motivo, e o worker segue de pé.
8. **Log:** nenhuma linha contém XML, CPF ou chave inteira (sonda com CPF fictício).
9. **Desempenho:** 5.000 notas sintéticas lidas em até 60 s no worker local.
10. **Isolamento:** RLS em todas as tabelas novas; uma pessoa do escritório A não vê lote, nota, quarentena nem link do B.

### Contratos congelados

**Banco**

```sql
create type origem_lote       as enum ('upload', 'email', 'link');
create type situacao_lote     as enum ('aguardando_envio', 'na_fila', 'lendo', 'concluido', 'falhou');
create type modelo_nota       as enum ('nfe', 'nfce', 'nfse');
create type situacao_nota     as enum ('lida', 'cancelada', 'fora_da_reforma', 'recebida');
create type assinatura_nota   as enum ('valida', 'invalida', 'ausente');
create type motivo_quarentena as enum ('assinatura_invalida', 'assinatura_ausente', 'cnpj_fora_da_carteira',
                                       'cnpj_de_outro_cliente', 'nao_e_nota', 'fora_do_leiaute', 'arquivo_grande');

config_entrada (escritorio_id uuid pk fk, apelido text unique not null, email_ligado bool default true,
                retencao_dias int default 90 check (retencao_dias in (30, 60, 90)),
                dia_pedido int default 3 check (dia_pedido between 1 and 28), pedido_ligado bool default false)
lote           (id uuid pk, escritorio_id uuid fk, origem origem_lote, situacao situacao_lote,
                criado_por uuid null, link_envio_id uuid null, recebidos int default 0, lidas int default 0,
                duplicadas int default 0, quarentena int default 0, clientes_novos int default 0,
                recebidas int default 0, erro text null, criado_em timestamptz, concluido_em timestamptz null)
nota           (id uuid pk, escritorio_id uuid fk, cliente_id uuid fk, lote_id uuid fk, chave text not null,
                modelo modelo_nota, numero text, serie text null, emitida_em timestamptz, competencia date,
                situacao situacao_nota, assinatura assinatura_nota, valor_total numeric(15,2),
                caminho_xml text null, xml_apagado_em timestamptz null, lida jsonb not null,
                versao_leitor text not null, criado_em timestamptz,
                unique (escritorio_id, chave))
quarentena     (id uuid pk, escritorio_id uuid fk, lote_id uuid fk, origem origem_lote, motivo motivo_quarentena,
                nome_arquivo text, chave text null, cnpj_emitente text null, caminho text,
                recebido_em timestamptz, resolvido_em timestamptz null, resolvido_por uuid null,
                resolucao text null check (resolucao in ('liberada', 'descartada')))
link_envio     (id uuid pk, escritorio_id uuid fk, cliente_id uuid fk, token_hash bytea unique,
                expira_em timestamptz, revogado_em timestamptz null, criado_por uuid, criado_em timestamptz)
```

- Filas pgmq:
  - `lotes` com `{ loteId, idRequisicao }`;
  - `analises` com `{ notaId, escritorioId, idRequisicao }`.
- Cron: `apagar_xml_vencido` (diário) e `pedir_notas` (diário, às 8h).

**Domínio** (`@conforma/dominio/nota`, puro)

```ts
type Decimal = string;
type NotaLida = {
  versaoLeitor: string;
  modelo: "nfe" | "nfce" | "nfse";
  chave: string;
  numero: string;
  serie: string | null;
  emitidaEm: string;            // ISO 8601 com fuso
  competencia: string;          // yyyy-MM
  ambiente: "producao" | "homologacao";
  emitente: { cnpj: string; razaoSocial: string; uf: string | null; municipioIbge: string | null; simples: boolean | null };
  destinatario: { tipo: "cnpj" | "cpf" | "exterior" | "ausente"; cnpj: string | null; uf: string | null; municipioIbge: string | null };
  itens: ItemLido[];
  totais: { vNF: Decimal; vBC: Decimal | null; vIBS: Decimal | null; vCBS: Decimal | null };
  nfse: DadosNfse | null;
};
type ItemLido = {
  n: number; ncm: string | null; nbs: string | null; cfop: string | null; descricao: string | null;
  quantidade: Decimal | null; unidade: string | null;
  componentes: { vProd: Decimal; vFrete: Decimal; vSeg: Decimal; vOutro: Decimal; vDesc: Decimal;
                 vICMS: Decimal; vFCP: Decimal; vPIS: Decimal; vCOFINS: Decimal };
  cst: string | null; cClassTrib: string | null;
  declarado: { vBC: Decimal | null; pIBSUF: Decimal | null; vIBSUF: Decimal | null; pIBSMun: Decimal | null;
               vIBSMun: Decimal | null; vIBS: Decimal | null; pCBS: Decimal | null; vCBS: Decimal | null } | null;
};
type DadosNfse = {
  cIndOp: string | null; cLocalidadeIncid: string | null; cTribNac: string | null; opSimpNac: string | null;
  vServ: Decimal; vDescIncond: Decimal; vISSQN: Decimal; vPIS: Decimal; vCOFINS: Decimal; vIBSTot: Decimal | null;
  municipioPrestador: string | null; municipioTomador: string | null; municipioPrestacao: string | null;
};

type Leitura =
  | { tipo: "nota"; nota: NotaLida }
  | { tipo: "cancelamento"; chave: string }
  | { tipo: "nao_e_nota" }
  | { tipo: "fora_do_leiaute"; motivo: string };

lerNota(xml: string): Leitura
conferirAssinatura(xml: string): "valida" | "invalida" | "ausente"
mascararChave(chave: string): string        // "…" + 6 últimos
```

A nota lida carrega todo campo que o leitor da prova (`prova-motor/harness/conferir.py`) manda ao motor. Os campos que a 004 precisar a mais entram por versão do leitor, com `versaoLeitor` novo.

**API** (contrato em `apps/web/shared/contratos/v1-entrada.ts`; o `v1.ts` da 001 não muda)

```
POST   /api/v1/lotes                         → 201 { lote, envio: { url, expiraEm, tamanhoMaximo } }
POST   /api/v1/lotes/{id}/enviado            → 202
GET    /api/v1/lotes?pagina&porPagina        → lista de Lote
GET    /api/v1/lotes/{id}                    → Lote (com o resumo)
GET    /api/v1/quarentena?motivo&pagina      → lista de ItemQuarentena
POST   /api/v1/quarentena/{id}/liberar       → 200 (cadastra o cliente se preciso)
POST   /api/v1/quarentena/{id}/descartar     → 204
GET    /api/v1/entrada                       → ConfigEntrada (endereço, ligado, retenção, pedido, contagem do mês)
PATCH  /api/v1/entrada                       → ConfigEntrada (só dono)
POST   /api/v1/entrada/apelido               → ConfigEntrada (só dono; troca o apelido)
GET    /api/v1/clientes/{id}/links-envio     → LinkEnvio[]
POST   /api/v1/clientes/{id}/links-envio     → 201 { link: LinkEnvio, url }   (a url aparece só aqui)
DELETE /api/v1/links-envio/{id}              → 204
GET    /api/v1/notas/{id}/xml                → 200 { url } (assinada por 60 s; registra na trilha)
GET    /api/v1/publico/envios/{token}        → { escritorio: { nome, logoUrl }, validoAte }
POST   /api/v1/publico/envios/{token}        → 202 { recebidos }
POST   /api/v1/webhooks/email                → 200
```

**Porta**

```ts
interface CaixaDeEntrada {          // adaptador por provedor
  validar(req: Request): Promise<EmailRecebido | null>;   // confere HMAC e carimbo
}
type EmailRecebido = { idMensagem: string; para: string; remetenteMascarado: string;
                       anexos: { nome: string; tipo: string; conteudo: Uint8Array }[] };
```

### Testes esperados

- **Leitor** (`packages/dominio`):
  - as amostras oficiais da Receita e as notas sintéticas da prova (`prova-motor/harness/gerar_sinteticas.py`) saem com os mesmos campos que o harness lia;
  - NFC-e, cancelamento, nota de 2025, nota recebida;
  - XML com DTD, XML truncado e PDF renomeado.
- **Assinatura:**
  - nota assinada vale;
  - um centavo alterado invalida;
  - certificado trocado invalida;
  - sem assinatura dá "ausente".
- **Worker:**
  - o resumo do lote misturado do critério 1;
  - ZIP bomba, ZIP com 5.001 entradas e ZIP dentro de ZIP dentro de ZIP;
  - cancelamento antes da nota;
  - sonda de log.
- **Rotas:**
  - papel (leitura não importa);
  - limites;
  - HMAC errado, carimbo velho e `Message-ID` repetido no webhook;
  - token vencido e revogado no link;
  - Turnstile.
- **pgTAP:** isolamento das cinco tabelas e chave única por escritório.
- **e2e:** importar um ZIP e ver o resumo; liberar da quarentena; enviar pelo link.

### Fronteira de arquivos

- `packages/dominio/src/nota/**`
- `apps/worker/src/entrada/**` e o registro da fila em `apps/worker/src/servidor.ts`
- `apps/web/app/api/v1/{lotes,quarentena,entrada,links-envio,notas}/**`, `apps/web/app/api/v1/clientes/[id]/links-envio/**`, `apps/web/app/api/v1/publico/envios/**` e `apps/web/app/api/v1/webhooks/email/**`
- `apps/web/adapters/caixa-entrada/**` e `apps/web/shared/contratos/v1-entrada.ts`
- `apps/web/features/{importar,quarentena,link-envio,conexoes}/**`, `apps/web/app/(app)/importar/**` e `apps/web/app/(publico)/enviar/[token]/**`
- `supabase/migrations/*_entrada_notas.sql` e `supabase/tests/entrada_*.sql`
- uma linha por regra nova em `apps/web/server/limites.ts`

### Decisões para o Alberto

1. Provedor do e-mail de entrada e domínio. Proposta: Cloudflare Email Routing, grátis com o domínio na Cloudflare.
2. Cadeia ICP-Brasil no MVP ou só com a 010. Proposta: com a 010.

## Fase 2 — Exploração

- Quem assina a NFS-e nacional e como conferir: amostras oficiais da Receita em `prova-motor/amostras/oficiais/`.
- `fast-xml-parser` (sem DTD) ou `@xmldom/xmldom` mais `xml-crypto` para a XMLDSig: escolher pelo que lê em fluxo e confere a assinatura com o mesmo DOM.

## Fase 3 — Plano + TDD  ⏳ [PORTÃO 2: Alberto aprova]

| # | Passo | Teste vermelho primeiro | Quem |
|---|---|---|---|
| 1 | Leitor puro e assinatura (`@conforma/dominio/nota`) | amostras oficiais e sintéticas; ataques de XML; assinatura alterada | dev-backend |
| 2 | Banco: cinco tabelas, filas, buckets, cron, RLS | pgTAP de isolamento e chave única | banco-supabase |
| 3 | Worker: fila `lotes`, ZIP seguro, roteamento, deduplicação, cadastro automático, retenção, pedido automático | lote misturado, ZIP bomba, sonda de log, 5.000 notas em 60 s | dev-backend |
| 4 | Rotas da equipe: lotes, quarentena, entrada, links, XML | contrato das rotas, papéis e limites | dev-backend |
| 5 | Link público e webhook do e-mail com o adaptador do provedor escolhido | HMAC, repetição, Turnstile, token vencido | dev-backend |
| 6 | Telas: Importar notas, Conexões (e-mail, link, quarentena), página pública de envio | componente e axe | dev-frontend |
| 7 | e2e e segurança | os três caminhos de ponta a ponta | qa-e2e |

Paralelo: 1 ∥ 2; depois 3, 4 e 5 em sequência na mesma branch. O passo 6 começa quando o `v1-entrada.ts` estiver congelado.
