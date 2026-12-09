# Conforma: como rodar

## Requisitos

- Node 24 (a versão está em `.nvmrc`). Com nvm: `nvm install` e `nvm use` na raiz.
- pnpm pelo corepack, na versão do campo `packageManager`: `corepack enable`.
- Docker só a partir do passo 2 (Supabase local).

## Comandos

```
pnpm install
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm guardas
pnpm build
```

- `pnpm --filter @conforma/web dev`: o web em `http://localhost:3000`.
- `pnpm --filter @conforma/worker start`: o worker (`PORT`, padrão 3001); só responde `GET /saude`.
- `pnpm format`: aplica o Prettier.

O worker roda o TypeScript direto no Node 24 (sem build). As guardas em `scripts/guardas` rodam do mesmo jeito e reprovam o uso de `service_role`, de rota sem `definirRota` e de URL de motor fora dos lugares permitidos.

## Variáveis

Copie os nomes de `.env.example` para um `.env` local (nunca versionado).
