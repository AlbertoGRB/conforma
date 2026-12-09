# Worker do Conforma (filas, análise, relatórios, avisos) para o Railway. Contexto: a raiz do repositório.
#
#   docker build -f deploy/worker/Dockerfile -t conforma-worker .
#
# O Node 24 roda o TypeScript direto (sem build). As variáveis entram pelo Railway (deploy/producao).

FROM node:24.22.3-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530
ENV NODE_ENV=production COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --prod --filter "@conforma/worker..." \
  && chown -R node:node /app
USER node
WORKDIR /app/apps/worker
# O Railway passa a porta em PORT; a saúde responde em /saude.
CMD ["node", "src/servidor.ts"]
