# Spec — Conforma · Ferramentas grátis

- ID: 009
- Autor (agente): Criador
- Data: 03/12/2026
- Tier: T2 (página pública, sem login)
- Status: aprovada pelo Alberto em 03/12/2026 (Portões 1 e 2)
- Branch: ferramentas-gratis
- Tamanho: S · complexidade baixa · paraleliza com a 013 · depende de: 002 (tabelas do motor), 006 (DANFSe em WASM)

## Fase 0 — Kickoff

### Contexto

A spec 000 põe no MVP duas ferramentas grátis, "para o público e o analista": o visualizador de DANFSe no navegador e a consulta de classificação (cClassTrib, NCM e NBS). Elas servem para o trabalho do dia a dia e também como porta de entrada: um contador que não conhece o Conforma usa a ferramenta e vê o convite para o teste grátis.

Peças que já existem:

- O DANFSe da Receita já roda em WASM no navegador (006). Hoje os arquivos dele (`/danfse/*`) exigem login.
- O motor do regime regular publica as tabelas oficiais em `dados-abertos`: classificações de CBS e IBS, NCM e NBS aplicáveis, e fundamentação legal.

### Decisão do Alberto (03/12/2026)

1. **Ferramentas públicas, sem login.** `/ferramentas` abre para qualquer pessoa e mostra o convite para o teste grátis.

### Decisão do Alberto (04/12/2026)

2. **Logado, o menu abre a tela dentro do sistema.** O item Ferramentas leva a `/caixa-de-ferramentas`, na área logada, com o menu lateral, as duas ferramentas e sem o convite para o teste grátis. A página pública `/ferramentas` continua igual para visitantes.

## Fase 1 — Spec

### Objetivo

Qualquer contador gera o DANFSe de uma NFS-e e descobre a classificação certa de um item sem cadastro, e o XML não sai do computador dele.

### Escopo (dentro)

1. **Página `/ferramentas`**, pública e com link no menu da área logada. Tem as duas ferramentas e o convite "Confira todas as notas da carteira: teste grátis".
2. **DANFSe no navegador.**
   - A pessoa escolhe um XML de NFS-e, e o PDF sai do WASM da 006 no próprio navegador.
   - O XML não é enviado a nenhum servidor.
   - O `proxy.ts` e a CSP liberam `/ferramentas` e `/danfse/*` sem sessão.
3. **Consulta de classificação.**
   - Busca por código (cClassTrib ou CST), por palavra da descrição, por NCM ou por NBS.
   - Cada resultado mostra: cClassTrib, descrição, CST, redução de IBS e de CBS, tipo de alíquota, documentos em que vale, vigência e fundamentação legal.
   - A tela diz de qual versão do motor vieram as tabelas.
4. **Tabelas no banco.**
   - Uma rotina do worker (`copiar_tabelas_do_motor`) copia as tabelas do motor do regime regular uma vez por dia.
   - Grava com a versão do motor e só troca o conteúdo quando a versão muda, de uma vez, numa transação.
   - A rota pública `GET /api/v1/publico/classificacoes?busca=` lê do banco. Nenhuma rota chama o motor (regra do `CONTRIBUTING.md`).

### Não-escopo (fora)

- Sugerir a classificação de um produto: é a Fase 2 (015).
- DANFE de NF-e e de NFC-e: só o DANFSe tem gerador oficial.
- Guardar histórico de busca, e qualquer IA.

### Segurança e LGPD

- O DANFSe não tem envio: nenhum dado pessoal da nota sai do navegador. O e2e confere a rede.
- A consulta não recebe nem devolve dado pessoal.
- A rota sai do `definirRota`, sem sessão, com Zod estrito e um limite novo, `ferramentas`: 30 buscas por minuto por IP.
- As tabelas têm RLS. `anon` só lê pela função de busca, e só o worker (`service_role`) escreve.

### Critérios de aceite

1. Sem login, abrir `/ferramentas`, escolher um XML de NFS-e e ver o PDF. Nenhuma requisição leva o XML.
2. Buscar um cClassTrib, uma palavra, um NCM ou uma NBS devolve as mesmas classificações que o motor devolve.
3. Copiar as tabelas duas vezes na mesma versão não duplica nada. Com versão nova, a troca é inteira.
4. Passar do limite responde 429. Busca com menos de 2 caracteres é recusada.
5. A página passa no axe e funciona no celular.

### Plano de testes (vermelhos antes do código)

- Domínio (`@conforma/dominio/classificacao`): normalizar a busca, separar código de texto, e montar as linhas a partir da resposta do motor.
- Worker: a cópia é idempotente, troca a versão por inteiro e, com o motor fora do ar, não apaga nada.
- Rota (`route.test.ts`): contrato, 429, nada de sessão e busca curta recusada.
- pgTAP: `anon` não escreve nem lê a tabela direto, só pela função.
- e2e: o DANFSe sem login e sem o XML na rede, e uma busca.

### Fronteira de arquivos

`packages/dominio/src/classificacao/`, `apps/worker/src/tabelas/`, `apps/web/app/ferramentas/`, `apps/web/app/(logado)/caixa-de-ferramentas/`, `apps/web/app/api/v1/publico/classificacoes/`, `apps/web/features/ferramentas/`, `apps/web/shared/contratos/v1-ferramentas.ts`, `supabase/migrations/2026120310*`, `supabase/testes/85` a `89`, e2e `ferramentas.spec.ts`. Ajustes pontuais em `proxy.ts`, `server/csp.ts`, `server/limites.ts`, no menu e no manual (019).
