# Spec — Conforma · Fundação

- ID: 001
- Autor (agente): Criador
- Data: 24/11/2026
- Tier: T2
- Status: aprovada (Portão 1, 24/11/2026), com o acréscimo "segurança em cada parte" pedido pelo Alberto no mesmo dia
- Branch: feat-fundacao   ·   Worktree: worktrees/conforma/feat-fundacao
- Tamanho: L (era M; cresceu com a camada de segurança de rota) · complexidade média · não paraleliza (é a base) · depende de: nada

## Fase 0 — Kickoff

### Contexto

É o primeiro código do Conforma. Toda feature seguinte precisa de quatro coisas que nascem aqui:

- o escritório (o tenant);
- quem pertence a ele e com que papel;
- o isolamento por RLS;
- a carteira de clientes.

O "Raio-X grátis" da 008 e a importação da 003 começam do cliente cadastrado. O cadastro automático por CNPJ cumpre o princípio 1 da spec 000: nada de digitar o que o sistema pode descobrir.

### Perguntas e respostas

1. **Uma pessoa pode estar em mais de um escritório?**
   - Sim no banco (tabela `membro`, N:N); não na tela do MVP, que mostra um escritório só.
   - O banco já nasce N:N porque o contador que atende dois escritórios é comum, e mudar o modelo depois exigiria migração com dado vivo.
2. **Como a sessão fica segura?**
   - O navegador não tem cliente Supabase. Entrar, sair e renovar a sessão passam pelo servidor, que grava o cookie com `httpOnly`, `secure` e `sameSite=lax`.
   - Todo dado chega pela `api/v1`.
   - Com o cliente Supabase no navegador, o `@supabase/ssr` grava o cookie por `document.cookie`, que não pode ser HTTP-only. Isso quebraria a regra da casa.
3. **Onde o RLS descobre o escritório da pessoa?**
   - Numa função que consulta a tabela `membro`, não num claim do JWT.
   - Remover alguém da equipe corta o acesso na hora. Com claim, o acesso duraria até o token expirar.
4. **De onde vêm os dados do CNPJ?**
   - Nesta ordem: BrasilAPI, depois OpenCNPJ, depois Minha Receita.
   - Timeout de 3 s em cada uma e cache de 7 dias.
   - O QSA (nomes de sócios) é descartado na hora e não é gravado.
   - A BrasilAPI informa `opcao_pelo_simples` e `opcao_pelo_mei`, e daí sai o regime sem perguntar ao contador.
5. **E o CNPJ alfanumérico?**
   - Desde julho de 2026 (IN RFB 2.229/2024), CNPJ novo pode ter letras nas 12 primeiras posições; os 2 dígitos verificadores continuam numéricos.
   - Por isso o CNPJ é `text` de 14 posições em maiúsculas, nunca número.
   - A validação calcula o dígito com o valor ASCII − 48 de cada caractere, como manda a IN.

### Opções consideradas

| Opção | Ganha | Perde | Decisão |
|---|---|---|---|
| RLS com função sobre a tabela `membro` | Revogação imediata, uma regra só para toda tabela | Uma consulta a mais por política (resolvida com índice e função `stable`) | **Escolhida** |
| Claim `escritorio_id` no JWT (hook de auth) | Política mais barata | Acesso removido continua até o token expirar; N:N complica | Fora |
| Schema por escritório | Isolamento físico | Cada migration roda N vezes; Supabase não ajuda | Fora |
| `api/v1` com Route Handlers e envelope da casa | Contrato testável, o mesmo para web e worker | Um pouco mais de código que Server Action solta | **Escolhida** |
| Server Actions direto nas telas | Rápido de escrever | Sem contrato; mistura tela e regra | Só como adaptador de entrada fino, se precisar |
| pnpm workspaces simples | Nada a aprender, cabe em 3 pacotes | Sem cache de build | **Escolhida**; Turborepo entra só se o CI passar de 10 min |

### Tech sugerida

Versões fixadas no lockfile na Fase 3. As principais saíram do Context7 em 24/11/2026 (spec 000).

- Next.js 16.4 (App Router, `proxy.ts` no lugar do antigo `middleware.ts`), React 19, TypeScript estrito, TanStack Query, Zod.
- Supabase: Postgres com RLS, Auth, Storage privado. `@supabase/ssr` 0.12 só no servidor.
- Node 24 LTS, pnpm (via `corepack`), Vitest, Playwright, pgTAP (`supabase test db`), GitHub Actions.
- E-mail transacional (confirmação e convite): um fornecedor com SMTP. O SMTP padrão do Supabase só serve para teste. A escolha sai na Fase 3 junto com o e-mail de entrada da 003, para ter um fornecedor só (candidatos: Postmark e Resend).

### Riscos

| Risco | Efeito | Resposta |
|---|---|---|
| Tabela nova sem RLS | Vazamento entre escritórios | Teste SQL que lista toda tabela de `public` e falha se alguma não tiver RLS ligada e ao menos uma política |
| `service_role` usada fora do servidor | Bypass total do RLS | Só em `apps/worker` e em `apps/web/adapters/supabase/admin.ts`; o CI busca a variável em qualquer outro arquivo e falha |
| APIs de CNPJ caem ou limitam | Cadastro trava | Três fontes em cadeia, cache de 7 dias, e o cadastro manual sempre funciona com aviso "não conseguimos consultar agora" |
| API de CNPJ ainda não aceita CNPJ alfanumérico | Cliente novo sem preenchimento | Teste de contrato com um CNPJ alfanumérico; se nenhuma fonte aceitar, o cadastro desse cliente é manual |
| Razão social de MEI e empresário individual traz o nome da pessoa | Dado pessoal no cadastro | Tratada como dado pessoal: não vai para log, não vai para a IA (017) |
| Docker não está instalado nesta máquina | Sem Supabase local | Os testes SQL e o e2e rodam no CI, que tem Docker; localmente usa um projeto Supabase de desenvolvimento ou instala o Docker Desktop (decisão do Alberto) |
| Convite enviado para o e-mail errado | Pessoa estranha entra | O convite só é aceito pela conta com o mesmo e-mail, expira em 7 dias e o token é guardado só como hash |
| O Supabase Auth vê o IP do nosso servidor, não o da pessoa | O limite por IP do Auth bloqueia todo mundo junto | Subir os limites do Auth no painel do Supabase e manter os nossos por IP real, lido do cabeçalho do proxy do Railway |
| Robô criando conta de teste grátis em massa | Custo e lixo no banco | Turnstile no criar conta e no esqueci a senha, verificado pela nossa rota, mais limite por IP |

### Segurança e LGPD

- **Dados pessoais tocados:**
  - nome e e-mail das pessoas da equipe (o escritório é o controlador; base legal: execução de contrato, art. 7º, V);
  - nome, cargo, telefone e e-mail dos contatos do cliente (o escritório é o controlador e o Conforma é o operador);
  - razão social de MEI e de empresário individual.
- **Nenhum dado de saúde** nesta feature.
- **Retenção:**
  - O contato some quando o cliente é excluído.
  - Os dados do escritório são apagados 30 dias depois do cancelamento, com exportação antes. A regra fica escrita no DPA e roda na 008.
- **Proteção:**
  - criptografia em repouso (Supabase) e TLS;
  - sessão só em cookie HTTP-only;
  - rotas que alteram dado conferem o cabeçalho `Origin`;
  - cabeçalhos de segurança: CSP, HSTS e `frame-ancestors 'none'`.
- **Trilha:** `evento_auditoria` grava quem fez o quê e em qual registro, só com IDs e nomes de campo. Nunca guarda o valor de um campo pessoal. A tabela só aceita inclusão.
- **Aceite:** termos de uso, política de privacidade e DPA aceitos no cadastro, com versão, data e pessoa. O IP não é guardado.

## Fase 1 — Spec  ✅ [PORTÃO 1: Alberto aprova]

### Objetivo

Que um escritório crie a conta, convide a equipe e monte a carteira de clientes digitando só o CNPJ, isolado de todos os outros escritórios.

### Escopo (dentro)

1. **Esqueleto do monorepo** (primeiro PR, pequeno, mergeado antes do resto para a 002 poder começar em paralelo):
   - Pastas: `apps/web`, `apps/worker` (só com rota de saúde), `packages/dominio`, `supabase/`, `e2e/`, `docs/`.
   - Configuração: TypeScript, ESLint, Vitest, `.gitignore`, `.env.example`.
   - Regras do projeto: `CONTRIBUTING.md`.
   - CI com lint, tipos e testes.
   - `packages/dominio` exporta por subcaminho (`@conforma/dominio/cnpj`, `@conforma/dominio/motor`), sem `index.ts` compartilhado. Cada feature escreve só a sua pasta.
2. **Entrar e criar conta:**
   - Criar conta com e-mail, senha e nome; confirmação por e-mail; entrar e sair; esqueci a senha.
   - Sessão renovada no `proxy.ts`.
3. **Boas-vindas, passo 1 — o escritório:**
   - O CNPJ preenche o nome.
   - A pessoa sobe o logo e escolhe a cor da marca.
   - Aceita os termos, a privacidade e o DPA.
   - Quem cria o escritório vira dono.
   - Os passos 2 e 3 (importar notas, conectar avisos) aparecem como "em breve" até a 003 e a 016.
4. **Equipe** (Configurações › Equipe):
   - Convidar por e-mail com papel; reenviar e cancelar convite.
   - Mudar papel e remover pessoa.
   - O escritório nunca fica sem dono.
5. **Clientes:**
   - Lista com busca por nome ou CNPJ e filtros por responsável, regime e situação, paginada.
   - Cadastro digitando o CNPJ: preenche razão social, nome fantasia, UF, município (IBGE), situação cadastral e regime.
   - **Enquadramento (Alberto, 26/11/2026):** o cadastro pede o enquadramento, que detalha o regime: Lucro Real, Lucro Presumido, Lucro Real ou Presumido (a definir), Simples Nacional, Simples Nacional híbrido (IBS e CBS fora do DAS) e MEI.
     - O regime continua existindo e é o que a análise, os avisos e o relatório leem. Lucro Real, Presumido e o a definir são `regular`; os dois Simples são `simples`.
     - O banco mantém os dois coerentes (gatilho `cliente_enquadramento` e restrição `cliente_enquadramento_coerente`): quem grava o enquadramento acerta o regime; quem grava só o regime (consulta de CNPJ, XML) ganha o padrão dele (`real_ou_presumido`, `simples` ou `mei`); repetir o mesmo regime mantém o detalhe.
     - A API aceita `enquadramento` no cadastro, na alteração e no filtro da lista; regime e enquadramento que não combinam levam 400 `regime_incoerente`.
     - O híbrido só fica marcado: a regra própria dele entra com a de 2027. Até lá a análise trata os dois Simples do mesmo jeito.
   - Edição, responsável, situação (ativo, pausado, arquivado) e exclusão (só o dono).
6. **Contatos do cliente:** nome, cargo, telefone (E.164), e-mail, canal preferido (WhatsApp ou e-mail) e se recebe avisos. São os destinatários da 006, da 013 e da 016.
7. **Papéis:**

   | Papel | O que pode fazer |
   |---|---|
   | dono | Tudo: escritório, equipe, termos, excluir cliente |
   | analista | Clientes e contatos (criar, editar, arquivar) |
   | leitura | Só vê |

8. **Telas:** menu lateral e cabeçalho do protótipo, mais Entrar, Criar conta, Boas-vindas, Clientes, Cliente (abas Cadastro e Contatos; as abas Notas e Pendências aparecem vazias até a 003 e a 004), Configurações › Escritório e Configurações › Equipe.
   - Os tokens de design (cores, tipografia, raio, espaçamento) saem do protótipo para `shared/ui`.
   - As telas seguem o padrão de acessibilidade AA.
9. **Trilha de auditoria** das ações da lista em "Contratos congelados".
10. **Dados de desenvolvimento:** o escritório fictício "Contábil Aurora" com clientes de CNPJ fictício válido. O seed nunca roda em produção.
11. **CI:**
    - lint, tipos, unitários, testes SQL (`supabase start` + `supabase test db`), build do web e o e2e do caminho feliz;
    - varredura de segredo (gitleaks) e auditoria de dependências de produção.
12. **Segurança em cada parte:** a camada de rota, o limite de requisições e as proteções da seção abaixo. Elas valem para toda rota desta feature e de todas as próximas.

### Não-escopo (fora)

- Entrar com Google ou SSO.
- MFA: entra antes do primeiro cliente pago e fica registrado como risco.
- Trocar de escritório na tela.
- Plano, limite de CNPJs por plano, teste grátis e cancelamento (008).
- Importar notas e cliente criado a partir do XML (003).
- E-mail de entrada, WhatsApp, IA e resumo da manhã (003, 016, 017, 013).
- Cadastro em lote por planilha: o cliente novo chega pelo XML na 003.
- Papel personalizado.
- Tela da trilha de auditoria: a tabela nasce aqui, a tela vem depois em Configurações.

### Segurança em cada parte (regra para toda feature)

Pedido do Alberto em 24/11/2026: cada parte do Conforma fala com as outras só pela própria API, com limite de requisições e as proteções da parte. Nenhuma parte lê o banco ou o interior de outra.

| Parte | Quem chama | Por onde | Proteções |
|---|---|---|---|
| Telas | a pessoa, no navegador | `api/v1` do web, com cookie HTTP-only | sessão, papel, limite por pessoa e por escritório, `Origin`, tamanho do corpo, Zod estrito, CSP |
| Rotas públicas (entrar, criar conta, esqueci a senha, aceitar convite; depois o link de envio da 003 e as ferramentas da 009) | qualquer um | `api/v1/publico/*` | limite por IP real (e por e-mail nas de acesso), Turnstile no criar conta e no esqueci a senha, resposta igual para e-mail que existe e que não existe |
| Webhooks (Asaas na 008, WhatsApp na 016, e-mail de entrada na 003) | o fornecedor | `api/v1/webhooks/<provedor>` | assinatura ou segredo do fornecedor conferido, idempotência pelo ID do evento, janela contra repetição, 2xx em erro permanente |
| Banco | o servidor web e o worker | supabase-js com a sessão da pessoa (RLS) | RLS em toda tabela; `service_role` só em `adapters/supabase/admin.ts` e no worker |
| Worker | o web | fila (pgmq) com mensagem tipada e validada por Zod | sem domínio público; só `/saude` na rede privada; mensagem leva `idRequisicao` e nunca XML ou dado pessoal |
| Motores (002) | só o adaptador `MotorCalculo` | rede privada do Railway | sem domínio público, concorrência, timeout e tamanho máximo; nenhuma rota repassa chamada direta ao motor |
| Fornecedores (CNPJ, e-mail, WhatsApp, IA, Asaas) | um adaptador por fornecedor | HTTPS de saída | timeout, limite de saída, segredo só em variável de ambiente, só o dado necessário |

**Camada de rota: toda rota da `api/v1` nasce de `definirRota`.** A ordem é sempre a mesma:

1. Gera o `idRequisicao`.
2. Recusa corpo acima do limite (1 MB por padrão; a rota de upload da 003 tem o dela).
3. Confere o `Origin` em método que altera dado.
4. Carrega a sessão e o papel; a rota pública pula este passo.
5. Aplica o limite de requisições da regra.
6. Valida parâmetros e corpo com Zod estrito: campo desconhecido é recusado.
7. Chama o domínio.
8. Responde no envelope.
9. Grava o log estruturado sem dado pessoal.

Erro interno responde `ERRO_INTERNO` com o `idRequisicao`, nunca stack trace nem mensagem do banco. O CI falha se um `route.ts` exportar handler que não saiu de `definirRota`.

**Limite de requisições:**

- O contador fica no Postgres: tabela `unlogged` com janela fixa e uma função atômica.
- Vale entre instâncias e sobrevive a reinício.
- Não precisa de um serviço a mais. Se o p95 da consulta passar de 10 ms, o contador muda para Redis sem mudar o contrato.
- Passar do limite responde 429 `LIMITE` com `Retry-After` e os cabeçalhos `RateLimit-Limit`, `RateLimit-Remaining` e `RateLimit-Reset`.
- O pg_cron limpa as janelas vencidas uma vez por dia.

| Regra | Chave | Limite inicial |
|---|---|---|
| `leitura` | pessoa | 300 por minuto |
| `escrita` | pessoa | 60 por minuto |
| `escritorio` (soma de tudo) | escritório | 1.000 por minuto |
| `cnpj` | escritório | 30 por minuto |
| `entrar` | IP · e-mail | 10 por IP e 5 por e-mail a cada 15 min |
| `criar_conta` | IP | 5 por hora |
| `esqueci_senha` | IP · e-mail | 5 por hora |
| `convite` | escritório | 50 por dia |
| `aceitar_convite` | IP | 20 por hora |
| `consultar_convite` | IP | 60 por hora |
| `conta_pelo_convite` | IP | 20 por hora |

Os números ficam num arquivo só (`apps/web/server/limites.ts`) e mudam sem mexer nas rotas. O Supabase Auth mantém os limites dele por baixo, como segunda camada.

**Outras proteções da 001:**

- **Cabeçalhos:** CSP com nonce, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` e `frame-ancestors 'none'`.
- **CORS:** só a própria origem.
- **Cookie de sessão:** `httpOnly`, `secure`, `sameSite=lax`, com prefixo `__Host-` se o `@supabase/ssr` aceitar o nome (a Fase 3 confere).
- **Sair** revoga o token de renovação.
- **Mensagens de acesso** iguais para e-mail que existe e que não existe.
- **Idempotência:** `POST` que cria algo caro (lote na 003, aviso na 006, cobrança na 008) aceita `Idempotency-Key`. A regra nasce aqui e o uso, nas features.
- **Log:** JSON estruturado, com um redator que apaga as chaves `cpf`, `email`, `telefone`, `nome`, `xml`, `senha` e `token`.
- **Toda spec de feature** tem a seção "Segurança da parte", com a linha da tabela acima preenchida para o que ela cria.

### Critérios de aceite

1. Uma pessoa cria conta, confirma o e-mail, cria o escritório digitando o CNPJ (nome preenchido) e aceita os três documentos; o aceite fica gravado com versão e data.
2. O dono convida um analista. O convite expira em 7 dias e só a conta com o mesmo e-mail consegue aceitar. Quem aceita entra só nesse escritório, com o papel do convite.
   - **Cadastro pelo link (Alberto, 25/11/2026):** o e-mail vai para a pessoa convidada com um link de uso único e validade de 7 dias. Quem ainda não tem conta cria o acesso na própria tela do link: o e-mail vem do convite e não pode ser trocado, a pessoa digita nome e senha, a conta nasce confirmada (o link chegou naquela caixa, então já prova o e-mail) e entra direto no escritório, sem passar pela criação de escritório. Quem já tem conta entra e aceita. Quem está com outra conta aberta é avisado e pode sair. Depois de usado, cancelado ou vencido, o link mostra só que o convite não vale mais.
3. Analista não altera escritório nem equipe, e leitura não altera nada. A rota responde 403 e o RLS recusa mesmo se a rota for contornada.
4. Não dá para remover nem rebaixar o último dono.
5. Digitar um CNPJ válido preenche razão social, nome fantasia, UF, município, situação cadastral e regime em até 3 s.
   - Com as três fontes fora, o cadastro segue manual com aviso.
   - CNPJ com dígito errado é recusado antes de qualquer consulta, e isso vale também para o alfanumérico.
6. O mesmo CNPJ não entra duas vezes no mesmo escritório, mas pode existir em escritórios diferentes.
7. Um usuário do escritório A não lê, não cria, não altera e não apaga nada do escritório B. A prova cobre toda tabela (pgTAP) e toda rota (teste de contrato).
8. Toda tabela de `public` tem RLS ligada; o teste falha se alguém criar uma sem.
9. O token de sessão só existe em cookie HTTP-only. O e2e confere que `localStorage` e `document.cookie` não têm token.
10. Criar, alterar e excluir escritório, membro, convite, cliente e contato gera evento de auditoria sem valor de campo pessoal.
11. O CI fica verde: lint, tipos, unitários, SQL, build, e2e, varredura de segredo e auditoria de dependências.
12. Toda rota da `api/v1` passa por `definirRota`; o CI falha se uma rota nascer sem.
13. Passar do limite responde 429 `LIMITE` com `Retry-After`, e o contador vale para duas instâncias do web ao mesmo tempo.
14. A sexta tentativa errada de entrar com o mesmo e-mail em 15 min é recusada. Criar conta sem Turnstile válido é recusado.
15. Corpo acima de 1 MB responde 413, campo desconhecido responde 400 e `Origin` de outro site responde 403.
16. Erro interno não mostra stack nem SQL e traz o `idRequisicao`, que aparece também no log.

### Contratos congelados

**Banco**

O schema `public` é o que a `api/v1` lê. O schema `privado` não fica exposto na API do Supabase.

```sql
create type papel            as enum ('dono', 'analista', 'leitura');
create type regime_cliente   as enum ('regular', 'simples', 'mei');   -- regular = Lucro Real ou Presumido
create type situacao_cliente as enum ('ativo', 'pausado', 'arquivado');
create type origem_cliente   as enum ('manual', 'cnpj', 'xml');
create type canal_contato    as enum ('whatsapp', 'email');

escritorio      (id uuid pk, cnpj text unique not null, nome text not null, nome_fantasia text,
                 logo_caminho text, cor_marca text, email_contato text, criado_em, atualizado_em)
membro          (escritorio_id uuid fk, usuario_id uuid fk auth.users, papel papel not null,
                 nome_exibicao text not null, criado_em, pk (escritorio_id, usuario_id))
convite         (id uuid pk, escritorio_id uuid fk, email citext not null, papel papel not null,
                 token_hash text unique not null, expira_em timestamptz not null, aceito_em timestamptz,
                 cancelado_em timestamptz, criado_por uuid, criado_em)
cliente         (id uuid pk, escritorio_id uuid fk, cnpj text not null, razao_social text not null,
                 nome_fantasia text, regime regime_cliente, uf char(2), municipio_ibge char(7),
                 situacao_cadastral text, situacao situacao_cliente not null default 'ativo',
                 responsavel_id uuid, origem origem_cliente not null, criado_em, atualizado_em,
                 unique (escritorio_id, cnpj),
                 fk (escritorio_id, responsavel_id) -> membro)       -- responsável é da mesma equipe
contato_cliente (id uuid pk, escritorio_id uuid fk, cliente_id uuid fk on delete cascade,
                 nome text not null, cargo text, telefone text, email citext,
                 canal_preferido canal_contato, recebe_avisos boolean not null default true,
                 criado_em, atualizado_em)
aceite_termos   (id uuid pk, escritorio_id uuid fk, usuario_id uuid fk, documento text
                 check in ('termos','privacidade','dpa'), versao text not null, aceito_em timestamptz)
evento_auditoria(id bigint identity pk, escritorio_id uuid fk, usuario_id uuid, acao text not null,
                 alvo_tipo text not null, alvo_id uuid, detalhes jsonb not null default '{}', criado_em)
cache_cnpj      (cnpj text pk, dados jsonb not null, fonte text not null, consultado_em timestamptz)
                 -- global, sem política: só o servidor lê e grava
```

- CNPJ sempre normalizado: 14 caracteres, `^[0-9A-Z]{12}[0-9]{2}$`.
- Telefone em E.164 (`+55...`).
- Storage: bucket privado `marcas`, caminho `<escritorio_id>/logo.<ext>`, leitura por URL assinada.

**Regra para toda tabela nova de qualquer feature**

- Coluna `escritorio_id uuid not null` com índice.
- RLS ligada.
- Políticas que usam só as funções abaixo.

```sql
privado.escritorios_do_usuario() returns setof uuid          -- stable, security definer, search_path ''
privado.tem_papel(escritorio uuid, papeis papel[]) returns boolean
public.criar_escritorio(cnpj text, nome text, nome_exibicao text) returns uuid   -- cria escritório + dono
public.aceitar_convite(token text) returns uuid               -- confere hash, validade e e-mail
-- cadastro pelo link do convite: as duas são só do service_role e passam pelo mesmo privado.aceitar_convite_para
public.convite_para_cadastro(p_token text) returns table (escritorio_nome, email, papel, expira_em, tem_conta)
public.aceitar_convite_da_conta_nova(p_token text, p_usuario uuid) returns uuid
```

- As funções de autorização e as duas de estado crítico são `security definer`, com `search_path` vazio e `revoke` de `public`.
- O resto é `security invoker`.
- Um gatilho em `membro` impede remover ou rebaixar o último dono.

**Ações de auditoria**

- `escritorio.criado`, `escritorio.alterado`
- `termos.aceitos`
- `convite.criado`, `convite.cancelado`, `convite.aceito`
- `membro.papel_alterado`, `membro.removido`
- `cliente.criado`, `cliente.alterado`, `cliente.arquivado`, `cliente.excluido`
- `contato.criado`, `contato.alterado`, `contato.excluido`

Em `detalhes` vão só IDs e nomes de campo.

**API v1** (envelope da casa)

- Sucesso: `{ dados }`.
- Lista: `{ dados, paginacao: { total, pagina, porPagina, totalDePaginas, temMais } }`.
- Erro: `{ erro: { codigo, mensagem, detalhes? } }`.

| Código | Status |
|---|---|
| `VALIDACAO` | 400 |
| `SEM_SESSAO` | 401 |
| `SEM_PERMISSAO` | 403 |
| `NAO_ENCONTRADO` | 404 |
| `DUPLICADO` | 409 |
| `REGRA_DE_NEGOCIO` | 422 |
| `LIMITE` | 429 |
| `ERRO_INTERNO` | 500 |

```
GET    /api/v1/eu                                  pessoa, escritório atual e papel
POST   /api/v1/escritorios                         criar no primeiro acesso
GET    /api/v1/escritorio · PATCH /api/v1/escritorio · PUT /api/v1/escritorio/logo
POST   /api/v1/termos/aceites
GET    /api/v1/equipe · PATCH /api/v1/equipe/{usuarioId} · DELETE /api/v1/equipe/{usuarioId}
POST   /api/v1/convites · POST /api/v1/convites/{id}/reenviar · DELETE /api/v1/convites/{id}
POST   /api/v1/convites/aceitar
POST   /api/v1/publico/convites/consultar          o que a tela do link mostra (token no corpo, nunca na URL)
POST   /api/v1/publico/convites/conta              cria a conta confirmada, aceita o convite e abre a sessão
GET    /api/v1/clientes?q=&responsavel=&regime=&situacao=&pagina=&porPagina=   (porPagina ≤ 100)
POST   /api/v1/clientes · GET /api/v1/clientes/{id} · PATCH /api/v1/clientes/{id} · DELETE /api/v1/clientes/{id}
GET    /api/v1/clientes/{id}/contatos · POST /api/v1/clientes/{id}/contatos
PATCH  /api/v1/clientes/{id}/contatos/{contatoId} · DELETE /api/v1/clientes/{id}/contatos/{contatoId}
GET    /api/v1/cnpj/{cnpj}                         consulta para preencher (30 por minuto por escritório)
```

**Limite de requisições (banco)**

```sql
create unlogged table privado.limite_taxa (chave text primary key, janela_inicio timestamptz not null, contagem int not null);
privado.consumir_limite(chave text, maximo int, janela_segundos int)
  returns table (permitido boolean, restante int, reinicia_em timestamptz)   -- atômica, security definer
```

**Servidor**

```ts
// apps/web/server: toda rota nasce daqui
definirRota({
  publica?: boolean,                       // padrão false: exige sessão
  papeis?: Papel[],                        // padrão: qualquer membro
  limite: NomeRegra | NomeRegra[],         // obrigatório
  corpo?: ZodSchema, consulta?: ZodSchema, // .strict()
  tamanhoMaximo?: number,                  // padrão 1 MB
}, async ({ ctx, corpo, consulta, idRequisicao }) => dados): RouteHandler

contextoDaRequisicao(req): Promise<{ usuarioId: string; escritorioId: string; papel: Papel }>   // 401 sem sessão
exigirPapel(ctx, ['dono', 'analista']): void                                                    // 403
limitarTaxa(regra: NomeRegra, chave: string): Promise<void>                                     // 429 LIMITE
ipReal(req): string                                                                             // cabeçalho do proxy do Railway
verificarTurnstile(token: string, ip: string): Promise<boolean>

// @conforma/dominio/cnpj (puro)
normalizarCnpj(texto: string): string | null      // tira máscara, maiúsculas; null se não tiver 14 posições
cnpjValido(cnpj: string): boolean                 // dígito verificador, numérico e alfanumérico
formatarCnpj(cnpj: string): string                // 12.ABC.345/01DE-35
regimeDoCadastro(d: { simples: boolean | null; mei: boolean | null }): RegimeCliente | null

interface ConsultaCnpj { consultar(cnpj: string): Promise<DadosCnpj | null> }   // porta
type DadosCnpj = { cnpj; razaoSocial; nomeFantasia; uf; municipioIbge; situacaoCadastral;
                   simples: boolean | null; mei: boolean | null; fonte: string; consultadoEm: string }
```

### Testes esperados

- **Unitários** (`packages/dominio`):
  - dígito do CNPJ numérico e alfanumérico, com casos da IN e casos com dígito trocado;
  - normalização com máscara, espaço e minúsculas;
  - regime do cadastro (MEI, Simples, regular, desconhecido).
- **Adaptador de CNPJ** (respostas gravadas, sem chamar a API real no CI):
  - a primeira fonte responde;
  - a primeira dá 5xx e a segunda responde;
  - a primeira estoura os 3 s;
  - as três falham e o resultado é `null`;
  - o QSA não aparece no resultado;
  - o cache de 7 dias é respeitado.
- **Contrato de rota**:
  - toda rota responde 401 sem sessão;
  - rota de dono responde 403 para analista e para leitura;
  - corpo inválido dá 400 com `detalhes`;
  - CNPJ repetido dá 409;
  - toda resposta sai no envelope.
- **SQL (pgTAP):**
  - isolamento A × B em cada tabela, nas quatro operações;
  - leitura não escreve;
  - o último dono fica;
  - convite vencido, cancelado ou aceito por outro e-mail é recusado;
  - o link do convite vale uma vez só, e a conta criada por ele é desfeita se o aceite falhar;
  - responsável de outro escritório é recusado;
  - `evento_auditoria` não aceita `update` nem `delete`;
  - toda tabela de `public` tem RLS.
- **E2E** (Playwright, CI):
  1. criar conta e confirmar pelo Mailpit do Supabase local;
  2. criar o escritório pelo CNPJ (fonte de CNPJ simulada);
  3. cadastrar cliente e contato;
  4. convidar analista, que entra e não vê os botões de equipe;
  5. conferir que não há token fora do cookie HTTP-only.
- **Camada de rota:**
  - ordem dos passos (corpo grande recusado antes da sessão; limite antes do Zod);
  - `Origin` de outro site dá 403;
  - campo desconhecido dá 400;
  - erro lançado no domínio vira `ERRO_INTERNO` sem stack, com `idRequisicao`;
  - o log não contém nenhuma das chaves proibidas.
- **Limite:**
  - a 61ª escrita no minuto dá 429 com `Retry-After`;
  - a janela vira e o contador zera;
  - duas conexões concorrentes não passam do máximo (teste SQL com chamadas paralelas);
  - o limite por e-mail de `entrar` vale mesmo trocando de IP.
- **Turnstile:** com as chaves de teste do Cloudflare, o token válido passa e o inválido é recusado.
- **Guardas de CI:**
  - a `service_role` só aparece nos dois lugares permitidos;
  - todo `route.ts` usa `definirRota`;
  - o gitleaks não acha segredo.

### Fronteira de arquivos

- **Escreve:**
  - raiz do repositório: `package.json`, `pnpm-workspace.yaml`, configs, `CONTRIBUTING.md`, `.github/workflows/ci.yml`;
  - `apps/web/**` e `apps/worker/**` (esqueleto);
  - `packages/dominio/package.json`, `packages/dominio/src/cnpj/**`;
  - `supabase/**` (config, migrations da fundação, seed, testes);
  - `e2e/**`, `docs/**`.
- **Não escreve** (é da 002): `deploy/motores/**`, `packages/dominio/src/motor/**`, `packages/motor-receita/**`, `.github/workflows/motores*.yml`.

## Fase 2 — Exploração

- Projeto novo, sem código para reaproveitar além do harness da prova (spike, fora desta feature).
- Nesta máquina: Node 22.23.3 (o projeto pede 24), sem pnpm (o `corepack` está disponível), sem Docker e sem Supabase CLI. Git e `gh` (logado) estão instalados.
- A BrasilAPI devolve `opcao_pelo_simples`, `opcao_pelo_mei` e `codigo_municipio_ibge`, o que cobre o cadastro sem pergunta. Falta conferir se ela aceita CNPJ alfanumérico: o teste de contrato da Fase 3 responde.

## Fase 3 — Plano + TDD  ✅ [PORTÃO 2: Alberto aprova]

### Como o trabalho anda

- **PR 1, esqueleto** (`feat-esqueleto`, tamanho S): é o único passo antes de abrir as duas worktrees. Depois do merge, a 001 segue em `feat-fundacao` e a 002 em `feat-motores`, em paralelo.
- **Push:** o push de branch de feature serve para rodar o CI. O merge na `main` é sempre com o seu OK (Portão 3).
- **Commits:** cada passo abaixo é um commit por caminho, com o teste vermelho antes do código.
- **Agentes:**
  - `dev-backend`: passos 1 a 6;
  - `banco-supabase`: passo 2;
  - `dev-frontend`: passo 7, depois que os tipos do passo 3 existirem;
  - `qa-e2e` e `seguranca-lgpd`: passo 8;
  - Codex: revisão da Fase 6.
  - Antes de cada tarefa delegada roda o Jev em modo sombra.

### Passos e testes (vermelho → verde)

| # | Passo | Testes que nascem vermelhos | Quem |
|---|---|---|---|
| 0 | **Esqueleto** (PR 1): `pnpm-workspace.yaml`, `packageManager: pnpm@12.23.0`, `.nvmrc` 24.22.3, TS estrito, ESLint, Vitest; `apps/web` com Next 16.4 e Tailwind 4; `apps/worker` com `/saude`; `packages/dominio` com `exports` por subcaminho; `CONTRIBUTING.md`; `ci.yml` com lint, tipos, testes, gitleaks e auditoria; `scripts/guardas/` | `guardas.test.ts`: `service_role` fora do lugar permitido, `route.ts` sem `definirRota`, URL do motor fora do adaptador; `saude.test.ts` do worker | dev-backend |
| 1 | **CNPJ puro** (`@conforma/dominio/cnpj`) | `cnpj.test.ts`: dígito numérico e alfanumérico (exemplo da IN `12ABC34501DE35`), dígito trocado, máscara, minúsculas, 13 e 15 posições; `regimeDoCadastro` com os quatro casos | dev-backend |
| 2 | **Banco:** tipos, tabelas, funções `privado.*`, `criar_escritorio`, `aceitar_convite`, gatilho do último dono, auditoria só-inclusão, `limite_taxa` + `consumir_limite` + limpeza no pg_cron, bucket `marcas`, seed do "Contábil Aurora" | `supabase/testes/*.test.sql` (pgTAP): isolamento A × B nas quatro operações de cada tabela, papéis, último dono, convite vencido, cancelado ou de outro e-mail, responsável de outro escritório, auditoria sem `update`/`delete`, RLS em toda tabela, limite com chamadas paralelas | banco-supabase |
| 3 | **Camada de rota:** `definirRota`, `contextoDaRequisicao`, `exigirPapel`, `limitarTaxa`, `ipReal`, `verificarTurnstile`, envelope, log com redator, cabeçalhos no `next.config`, `proxy.ts` | `definir-rota.test.ts` (ordem dos passos, 413, 403 de `Origin`, 400 de campo desconhecido, 401, 403, 429 com cabeçalhos, `ERRO_INTERNO` sem stack); `log.test.ts` (chaves proibidas); `turnstile.test.ts` (chaves de teste) | dev-backend |
| 4 | **Acesso:** criar conta, confirmar, entrar, sair, esqueci e redefinir a senha, com cookie HTTP-only definido pelo servidor | `app/api/v1/publico/**/route.test.ts`: limites por IP e por e-mail, Turnstile obrigatório, a mesma resposta para e-mail existente e inexistente, o cookie sai com `httpOnly`/`secure`/`sameSite` | dev-backend |
| 5 | **Escritório, termos, equipe e convites,** com a porta `EnviadorEmail` (Mailpit no local e no CI) | contrato de cada rota: 401, 403 por papel, 400, 409, envelope; convite expira; último dono; eventos de auditoria gravados sem valor pessoal | dev-backend |
| 6 | **Clientes, contatos e CNPJ:** adaptador em cadeia BrasilAPI → OpenCNPJ → Minha Receita, com cache de 7 dias | `adapters/cnpj/*.test.ts` com respostas gravadas (as seis situações da seção "Testes esperados"); contrato das rotas de clientes e contatos (filtros, paginação com `porPagina` ≤ 100, 409 de CNPJ repetido, limite `cnpj`) | dev-backend |
| 7 | **Telas:** tokens do protótipo em `shared/ui`, menu lateral, Entrar, Criar conta, Boas-vindas, Clientes, Cliente (Cadastro e Contatos), Configurações › Escritório e › Equipe, cada uma com os estados carregando, vazio e erro | testes de componente dos formulários (CNPJ preenche, erro do envelope aparece no campo); acessibilidade com axe nas telas | dev-frontend |
| 8 | **Ponta a ponta e auditoria:** o e2e do caminho feliz, a revisão de segurança e LGPD e a prova de que a suíte falha quando a regra quebra (desligar uma política e ver o teste ficar vermelho) | `e2e/fundacao.spec.ts` (os cinco passos da seção "Testes esperados") | qa-e2e, seguranca-lgpd |

### Dependências

- **Da 002:** nada. A 001 só reserva o caminho `@conforma/dominio/motor`.
- **Infraestrutura:**
  - Supabase: um projeto de desenvolvimento ou o Docker Desktop (o Supabase local precisa dele). Sem os dois, o banco só roda no CI.
  - Chaves do Turnstile: as de teste servem para desenvolvimento e CI; as de produção ficam para antes de abrir o teste grátis.
  - Fornecedor de e-mail: só para produção. No local e no CI vale o Mailpit.
- **Proposta de ajuste:** a spec 000 pede Node 24. Desde outubro a LTS ativa é o 26 (26.13.1), e o 24 está em manutenção até abril de 2028. Mantive o 24; a troca é uma linha no `.nvmrc` e no CI.

## Fase 5 — Execução

_A preencher._

## Fase 6 — Revisão (Revisor / Codex)

_A preencher._

## Fase 7 — Merge  ✅ [PORTÃO 3: Alberto aprova]

_A preencher._
