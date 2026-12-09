# WhatsApp de avisos: Evolution API (spec 016)

A Evolution API v2 conecta o número de avisos do escritório por QR code. Cada escritório é uma instância, com nome aleatório (`conforma-<hex>`). O Conforma fala com ela só pelo servidor web e pelo worker; o navegador nunca chega nela.

## Imagem

`evoapicloud/evolution-api:v2.3.8`, fixada pelo digest do índice multi-arquitetura:

```
sha256:b2712c06caf333c7a7ade3bbbdd25f70c32abb74537ec75f786c24c99675deb3
```

O digest sai de `docker buildx imagetools inspect evoapicloud/evolution-api:v2.3.8`, que só lê. Para atualizar, troque a tag e o digest no `Dockerfile` e no `compose.yml`, rode o teste de contrato (abaixo) e só então faça o deploy.

## Produção no Railway

Dois serviços no mesmo projeto do worker, na mesma rede privada:

1. **Postgres** da Evolution (serviço de banco do Railway, separado do Supabase).
2. **evolution-api**, com o Dockerfile deste diretório (`deploy/whatsapp/railway.json`).

Regras:

- Sem domínio público e sem TCP proxy. O web e o worker usam `EVOLUTION_URL=http://<serviço>.railway.internal:8080`.
- O web e o worker rodam no mesmo projeto do Railway: o web chama a Evolution direto para conectar, pedir o QR, ver a situação e desconectar; só o envio de mensagem sai exclusivamente do worker.
- O webhook vai da Evolution para `URL_PUBLICA/api/v1/webhooks/whatsapp/<instancia>`, com o cabeçalho `x-conforma-token` de cada instância. A URL pública do web precisa ser alcançável a partir da rede do Railway.

Variáveis do serviço da Evolution:

| Variável                                                                                           | Valor                                                                       |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `SERVER_URL`                                                                                       | `http://<serviço>.railway.internal:8080`                                    |
| `AUTHENTICATION_API_KEY`                                                                           | chave longa e aleatória (a mesma de `EVOLUTION_API_KEY` no web e no worker) |
| `DATABASE_PROVIDER`                                                                                | `postgresql`                                                                |
| `DATABASE_CONNECTION_URI`                                                                          | referência à URL do Postgres do Railway                                     |
| `DATABASE_CONNECTION_CLIENT_NAME`                                                                  | `conforma`                                                                  |
| `CACHE_REDIS_ENABLED` / `CACHE_LOCAL_ENABLED`                                                      | `false` / `true`                                                            |
| `DATABASE_SAVE_DATA_NEW_MESSAGE`, `_MESSAGE_UPDATE`, `_CONTACTS`, `_CHATS`, `_HISTORIC`, `_LABELS` | `false`: a Evolution não guarda conteúdo de conversa                        |
| `DATABASE_SAVE_DATA_INSTANCE`                                                                      | `true` (a sessão precisa sobreviver a um reinício)                          |
| `WEBHOOK_GLOBAL_ENABLED`                                                                           | `false` (o webhook é por instância)                                         |
| `DEL_INSTANCE`                                                                                     | `false`                                                                     |
| `LOG_LEVEL`                                                                                        | `ERROR,WARN`                                                                |

No web e no worker: `EVOLUTION_URL` e `EVOLUTION_API_KEY` (só no servidor; nunca em `NEXT_PUBLIC_*`).

Número bloqueado, sessão que cai e outras falhas da Evolution não derrubam o aviso: o worker cai para o e-mail e alerta o dono (spec 016).

## Local e teste de contrato

O `compose.yml` sobe a Evolution com o Postgres dela, só em `127.0.0.1:8080`. Ele não sobe sozinho com o resto do projeto.

```bash
EVOLUTION_API_KEY=qualquer-chave-local docker compose -f deploy/whatsapp/compose.yml up -d
EVOLUTION_URL=http://127.0.0.1:8080 EVOLUTION_API_KEY=qualquer-chave-local \
  pnpm exec vitest run apps/web/adapters/evolution/contrato.test.ts
docker compose -f deploy/whatsapp/compose.yml down
```

O teste cria uma instância, pede o QR, confere a situação e apaga a instância. Não envia mensagem. Sem `EVOLUTION_URL` ele fica pulado, e é assim na CI.

Os testes do adaptador usam respostas montadas a partir da documentação da Evolution v2 (`apps/web/adapters/evolution/fixtures/`). Quando alguém rodar o contrato local pela primeira vez, vale comparar uma resposta real com elas e ajustar o que divergir.
