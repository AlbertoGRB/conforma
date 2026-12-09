# Site do Conforma (Next.js) para o Railway. Contexto: a raiz do repositório.
#
#   docker build -f deploy/web/Dockerfile --build-arg NEXT_PUBLIC_TURNSTILE_SITE_KEY=... -t conforma-web .
#
# O gerador de DANFSe é compilado aqui, com o Go fixado no VERSAO.json, e o build falha se o
# SHA-256 do .wasm sair diferente. As variáveis de execução entram pelo Railway (deploy/producao).

FROM golang:1.27.0-bookworm@sha256:ded31c68586d2e49e760acc2e65a884b23d032e9bbbed0ae0c55abd3fcaf4452 AS go

FROM node:24.22.3-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS base
ENV NEXT_TELEMETRY_DISABLED=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app

FROM base AS danfse
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY --from=go /usr/local/go /usr/local/go
ENV PATH=/usr/local/go/bin:$PATH
COPY deploy/danfse deploy/danfse
RUN bash deploy/danfse/build.sh --conferir && node deploy/danfse/nomear.mjs

FROM base AS construcao
COPY . .
RUN pnpm install --frozen-lockfile --filter "@conforma/web..."
COPY --from=danfse /app/apps/web/public/danfse apps/web/public/danfse
# A chave pública do Turnstile entra no JavaScript do navegador na hora do build.
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
RUN pnpm --filter @conforma/web build

FROM base AS execucao
ENV NODE_ENV=production
COPY --from=construcao --chown=node:node /app /app
USER node
WORKDIR /app/apps/web
# O Railway passa a porta em PORT; o next start lê essa variável.
CMD ["node", "node_modules/next/dist/bin/next", "start"]
