# Como contribuir

O Conforma é um monorepo pnpm: `apps/web` (Next 16), `apps/worker` (Node 24), `packages/dominio`
(regra pura, exporta por subcaminho, sem `index.ts` na raiz) e `packages/motor-receita` (adaptador
dos motores da Receita). As specs ficam em `specs/`, uma por feature.

Ao enviar uma contribuição, você concorda que ela é distribuída sob a mesma licença do projeto, a
GNU AGPL 3.0 (`LICENSE`).

## Processo

- Toda feature começa por uma spec em `specs/`, com contratos e fronteira de arquivos, antes do
  código.
- TDD: teste vermelho antes do código. Teste que nunca falhou não vale.
- Commits pequenos, por caminho, com mensagem em pt-BR no imperativo.
- Toda mudança entra por pull request, com os comandos abaixo verdes.
- A fronteira de arquivos de cada spec vale: uma feature não escreve na pasta de outra.

## Estrutura

- `apps/web`: `app/` só monta a rota e a tela. Fora dela, `features/<x>/{ui,hooks,api,model}`,
  `shared/{ui,lib}`, `adapters/<provedor>/` e `server/` (rota, limites, log). Tela nunca importa
  `adapters/`.
- `packages/dominio` exporta por subcaminho (`@conforma/dominio/cnpj`, `@conforma/dominio/motor`).
  Regra pura: sem React, sem Supabase, sem relógio, sem env.
- O worker só expõe `GET /saude`, na rede privada.
- Teste ao lado do arquivo (`x.test.ts`); contrato de rota em `route.test.ts`; ponta a ponta em
  `e2e/`.
- Nomes em pt-BR; inglês só onde a ferramenta exige. Nada de `utils`, `helpers` ou `stuff`.

## Segurança em cada parte

- Todo `route.*` de `apps/web/app/**` (inclusive fora de `api/`) só exporta
  `export const MÉTODO = definirRota(...)`, de `@/server/definir-rota` (origem, sessão, limite, Zod
  estrito, envelope, log). O CI falha se um handler não sair dela.
- O navegador não tem cliente Supabase: sessão e dados passam pela `api/v1`, com cookie HTTP-only
  definido pelo servidor.
- `SUPABASE_SERVICE_ROLE_KEY` só em `apps/web/adapters/supabase/admin.ts` e em `apps/worker`.
- URLs dos motores só em `packages/motor-receita`, `deploy/**`, `.github/workflows/motores.yml` e
  `vigia-motores.yml`; nenhuma rota repassa chamada ao motor.
- Sem dado pessoal em log, erro, fixture ou prompt: nada de CPF, e-mail, telefone, nome, XML, senha
  ou token. O redator do log apaga essas chaves. Testes usam só dados sintéticos.
- Segredo só em variável de ambiente. O modelo é o `.env.example`, só com nomes; nunca versione um
  `.env` real.

As guardas em `scripts/guardas` reprovam o que fugir dessas regras.

## Banco

- Migrações em `supabase/migrations`, no formato do Supabase CLI. Testes SQL (pgTAP) em
  `supabase/testes/`, sempre sobre a recusa.
- RLS em toda tabela, negando por padrão. O escritório da pessoa vem de função que consulta
  `membro`, nunca de claim do JWT.
- Views com `security_invoker = on`; policy precisa de GRANT; `SECURITY DEFINER` só com
  `search_path` fixo e `revoke` de public, e só para estado crítico.
- Migração aditiva e reversível, provada em `begin ... rollback`.

## Comandos (Node 24 via `.nvmrc`, pnpm pelo corepack)

`pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm guardas`, `pnpm db:provar`,
`pnpm test:e2e` e `pnpm build`. Tudo verde antes de abrir o pull request.

## Estilo

pt-BR em nomes, mensagens e docs. Sem emoji, sem travessão.
