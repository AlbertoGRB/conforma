# Produção: conformafiscal.com.br

Tudo que depende do domínio já está no código como variável. Este roteiro diz o que fazer, e em que
ordem, no dia em que o domínio for comprado. Nenhum valor secreto aparece aqui: as chaves entram
direto no Railway e na Cloudflare.

## Endereços

| Endereço                             | Para quê                                                                           | Onde aponta                                                   |
| ------------------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `app.conformafiscal.com.br`          | o sistema                                                                          | serviço `web` do Railway                                      |
| `conformafiscal.com.br`              | por enquanto, redireciona para o app; depois, o site de vendas                     | regra de redirecionamento da Cloudflare                       |
| `notas.conformafiscal.com.br`        | e-mail de entrada de notas: `<apelido>@notas.conformafiscal.com.br`                | Email Routing da Cloudflare e Worker `conforma-email-entrada` |
| `nao-responda@conformafiscal.com.br` | remetente dos convites, da confirmação de cadastro, da troca de senha e dos avisos | Resend                                                        |

## Ordem do dia do domínio

### 1. Registro.br e Cloudflare

1. Comprar `conformafiscal.com.br` no Registro.br.
2. Na Cloudflare (plano Free), adicionar o domínio.
3. No Registro.br, trocar os servidores DNS pelos dois que a Cloudflare mostrar. A troca pode levar
   algumas horas para valer.

### 2. Resend (e-mail)

1. Adicionar o domínio `conformafiscal.com.br` com a região **São Paulo (`sa-east-1`)**, para o envio
   sair do Brasil.
2. Criar na Cloudflare os registros que o Resend mostrar, todos sem proxy (nuvem cinza): o DKIM em
   `resend._domainkey` e os dois de envio em `send` (MX e TXT).
3. Criar também o DMARC: registro TXT `_dmarc` com `v=DMARC1; p=none;`.
4. Desligar o rastreio de abertura e de clique do domínio. O e-mail do Conforma não precisa saber se
   a pessoa abriu, e o rastreio de clique faria o link do convite passar por um endereço do Resend.
5. Esperar o domínio ficar "Verified".
6. Criar a chave de API só com permissão de envio ("Sending access"), restrita a este domínio. Ela é
   a `SMTP_SENHA` do web e do worker e a `GOTRUE_SMTP_PASS` do `supabase-login`.

### 3. Supabase dentro do Railway

Decisão de 26/11/2026: o Supabase roda como serviços do próprio projeto do Railway
(`deploy/supabase`), sem conta no Supabase. O ambiente de teste já usa essa montagem; o passo a
passo de criação, segredos e migrações está em `deploy/teste/README.md`. No dia do domínio:

1. No `supabase-login`, trocar `GOTRUE_SMTP_ADMIN_EMAIL` por `nao-responda@conformafiscal.com.br` e
   `GOTRUE_SMTP_PASS` pela chave do Resend com o domínio verificado. `GOTRUE_SITE_URL` e
   `GOTRUE_URI_ALLOW_LIST` já leem o `URL_PUBLICA` do `web` por referência.
2. Apagar a variável `GOTRUE_MAILER_AUTOCONFIRM` do `supabase-login`. O ambiente de teste usa
   `true` para o cadastro sem confirmação; sem a variável, vale o `false` do Dockerfile.
3. Os modelos (`supabase/templates`), os assuntos e os ajustes do Auth (confirmação obrigatória,
   senha mínima, limites) já entram pelo `deploy/supabase/login/Dockerfile` e pelo portão.
4. Antes de dado real: backup do volume do `supabase-banco` (o Railway não faz sozinho) e a decisão
   de manter o portão do Supabase no endereço do Railway ou num subdomínio próprio.

### 4. Turnstile (anti-robô)

Criar o widget na Cloudflare com o hostname `app.conformafiscal.com.br`. A chave do site é a
`NEXT_PUBLIC_TURNSTILE_SITE_KEY` e o segredo é a `TURNSTILE_SECRET_KEY` (as duas no serviço `web`).

### 5. Railway

O projeto `conforma` já existe, com os serviços do ambiente de teste (`deploy/teste/README.md`), os
do Supabase entre eles. Todos saem do mesmo repositório; em cada um, informe o diretório raiz e o
arquivo de configuração (Settings, Config-as-code):

| Serviço                  | Diretório raiz     | Arquivo de configuração                         | Domínio público             |
| ------------------------ | ------------------ | ----------------------------------------------- | --------------------------- |
| `web`                    | `/`                | `/deploy/web/railway.json`                      | `app.conformafiscal.com.br` |
| `worker`                 | `/`                | `/deploy/worker/railway.json`                   | nenhum                      |
| `motor-regime-regular`   | `/deploy/motores`  | `/deploy/motores/regime-regular/railway.json`   | nenhum                      |
| `motor-simples-nacional` | `/deploy/motores`  | `/deploy/motores/simples-nacional/railway.json` | nenhum                      |
| `evolution` (opcional)   | `/deploy/whatsapp` | `/deploy/whatsapp/railway.json`                 | nenhum                      |
| `supabase-*` (cinco)     | `/`                | `/deploy/supabase/<serviço>/railway.json`       | só o `supabase-portao`      |

Depois:

1. No `web`, em Networking, adicionar o domínio `app.conformafiscal.com.br`. O Railway mostra um
   CNAME; criar na Cloudflare o registro CNAME `app` com esse valor, sem proxy até o Railway emitir
   o certificado. Se depois ligar o proxy, usar o modo SSL/TLS "Full".
2. Na Cloudflare, para o endereço principal: um registro A `@` para `192.0.2.1` com proxy ligado e
   uma regra de redirecionamento 301 de `conformafiscal.com.br/*` para
   `https://app.conformafiscal.com.br/${1}`.
3. Preencher as variáveis da tabela abaixo. As que valem para o web e para o worker podem ficar
   como variáveis compartilhadas do projeto.

### 6. Variáveis

Os nomes são os do `.env.example`. "Segredo" quer dizer gerar ou copiar do fornecedor, nunca
escrever em arquivo do repositório.

| Variável                                            | web | worker | Valor                                                       |
| --------------------------------------------------- | :-: | :----: | ----------------------------------------------------------- |
| `URL_PUBLICA`                                       |  x  |   x    | `https://app.conformafiscal.com.br`                         |
| `SUPABASE_URL`                                      |  x  |   x    | `https://${{supabase-portao.RAILWAY_PUBLIC_DOMAIN}}`        |
| `SUPABASE_ANON_KEY`                                 |  x  |        | referência `${{supabase-portao.ANON_KEY}}`                  |
| `SUPABASE_SERVICE_ROLE_KEY`                         |  x  |   x    | referência `${{supabase-portao.SERVICE_ROLE_KEY}}`          |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`                    |  x  |        | do widget (entra no build)                                  |
| `TURNSTILE_SECRET_KEY`                              |  x  |        | segredo, do widget                                          |
| `SMTP_HOST`                                         |  x  |   x    | `smtp.resend.com`                                           |
| `SMTP_PORTA`                                        |  x  |   x    | `465`                                                       |
| `SMTP_SEGURO`                                       |  x  |   x    | `true`                                                      |
| `SMTP_USUARIO`                                      |  x  |   x    | `resend`                                                    |
| `SMTP_SENHA`                                        |  x  |   x    | segredo, a chave de envio do Resend                         |
| `EMAIL_REMETENTE`                                   |  x  |   x    | `Conforma <nao-responda@conformafiscal.com.br>`             |
| `MOTOR_REGIME_URL`                                  |  x  |   x    | `http://motor-regime-regular.railway.internal:8080`         |
| `MOTOR_SIMPLES_URL`                                 |  x  |   x    | `http://motor-simples-nacional.railway.internal:8082`       |
| `EMAIL_ENTRADA_DOMINIO`                             |  x  |        | `notas.conformafiscal.com.br`                               |
| `EMAIL_ENTRADA_SEGREDO`                             |  x  |        | segredo, o mesmo do `wrangler secret put SEGREDO_EMAIL`     |
| `DESTINO_HASH_SEGREDO`                              |  x  |   x    | segredo, `openssl rand -base64 32`, o mesmo nos dois        |
| `ANALISE_CONCORRENCIA`                              |     |   x    | `8`                                                         |
| `RELATORIO_CONCORRENCIA`                            |     |   x    | `2` (cada um reserva uns 300 MB)                            |
| `ASAAS_URL`, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN` |  x  |        | só quando a cobrança entrar                                 |
| `EVOLUTION_URL`, `EVOLUTION_API_KEY`                |  x  |   x    | só com o WhatsApp: `http://evolution.railway.internal:8080` |
| `OPENAI_API_KEY`, `IA_MODELO`                       |  x  |        | opcional: sem a chave, os textos saem do modelo pronto      |

O Railway define o `PORT` de cada serviço. Os motores escutam nas portas fixas 8080 e 8082.

### 7. E-mail de entrada de notas

Seguir `deploy/email-entrada/README.md`. O `WEBHOOK_URL` já aponta para
`https://app.conformafiscal.com.br/api/v1/webhooks/email`, e o Email Routing fica no domínio
`notas.conformafiscal.com.br`.

### 8. Ligar as rotinas

No banco local, todas as rotinas do pg_cron nascem desligadas, e as migrações fazem o mesmo no
Railway. Depois que o worker estiver no ar, pelo proxy TCP do `supabase-banco` (`deploy/teste/README.md`):

```sql
select jobname, schedule, active from cron.job order by jobname;
select cron.alter_job(jobid, active := true) from cron.job where not active;
```

A exportação de dados do escritório (spec 020) tem uma rotina própria, `expirar-exportacoes`
(`40 5 * * *`, todo dia), que apaga do bucket `exportacoes` os ZIPs com mais de 7 dias e marca
a exportação como expirada. Ela nasce desligada como as outras, então o comando acima a liga junto.
Sem ela, os arquivos continuam no bucket depois do prazo (a URL assinada dura só 5 minutos, mas o
arquivo fica guardado). A geração em si (`gerar_exportacoes`) não é uma rotina agendada: vem da
fila `rotinas` do worker, então basta o worker estar no ar.

### 9. Prova final

1. `https://app.conformafiscal.com.br/entrar` abre com cadeado, e `https://conformafiscal.com.br`
   leva até ele.
2. Criar uma conta com um e-mail seu: o "Confirme seu e-mail no Conforma" chega na caixa de entrada,
   e não no spam.
3. Convidar outro e-mail seu, abrir o link no celular, fora da rede de casa, e criar o acesso.
4. Mandar um XML de teste para o `<apelido>@notas.conformafiscal.com.br` do escritório e ver o lote
   aparecer.
5. Abrir o DANFSe de uma NFS-e duas vezes. Na segunda, o navegador não baixa o gerador de novo
   (cache de um ano, porque o nome do arquivo leva o SHA-256).

## O que já está pronto no código

- Os links dos e-mails saem de `URL_PUBLICA`; nenhum endereço está fixo.
- O envio por SMTP já aceita usuário, senha e conexão segura (Resend).
- Os e-mails de cadastro e de troca de senha estão em português (`supabase/templates`).
- As imagens do web e do worker (`deploy/web/Dockerfile` e `deploy/worker/Dockerfile`) foram
  construídas e testadas na máquina. A do web compila o DANFSe com o Go fixado e confere o SHA-256.
- O site já entrega o DANFSe comprimido em gzip, e os arquivos com o SHA-256 no nome ficam em cache
  por um ano.
- O e2e continua usando o Mailpit, mesmo com o Resend no `.env.local`.
