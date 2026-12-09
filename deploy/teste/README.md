# Ambiente de teste no Railway

Como subir o Conforma inteiro dentro do Railway, inclusive o Supabase, para testar antes do
domínio próprio. A produção segue o mesmo desenho (`deploy/producao/README.md`).

Os motores ficam só na rede interna do Railway: `motor-regime-regular:8080` e
`motor-simples-nacional:8082`.

## Serviços

| Serviço                  | O que é                                  | Config                      |
| ------------------------ | ---------------------------------------- | --------------------------- |
| `web`                    | site (Next.js)                           | `deploy/web`                |
| `worker`                 | análises, relatórios e mensagens         | `deploy/worker`             |
| `motor-regime-regular`   | motor oficial do regime regular          | `deploy/motores`            |
| `motor-simples-nacional` | motor oficial do Simples                 | `deploy/motores`            |
| `supabase-banco`         | Postgres do Supabase, volume de 5 GB     | `deploy/supabase/banco`     |
| `supabase-login`         | Auth (GoTrue)                            | `deploy/supabase/login`     |
| `supabase-consultas`     | PostgREST                                | `deploy/supabase/consultas` |
| `supabase-arquivos`      | Storage, volume de 5 GB em `/mnt`        | `deploy/supabase/arquivos`  |
| `supabase-portao`        | portão público (Caddy, no lugar do Kong) | `deploy/supabase/portao`    |

As versões do Supabase são as mesmas da CLI local, onde rodam os testes pgTAP. O portão exige o
cabeçalho `apikey` com a chave anon ou a service_role; só ficam abertos o link dos e-mails do login
e os links assinados de arquivo, que o navegador abre sozinho.

Os segredos (`POSTGRES_PASSWORD` e `JWT_SECRET` no `supabase-banco`, `ANON_KEY` e
`SERVICE_ROLE_KEY` no `supabase-portao`) foram gerados na criação e nunca passaram pela tela. Os
outros serviços leem esses valores por referência (`${{supabase-banco.JWT_SECRET}}`), então cada
segredo mora num lugar só. As chaves anon e service_role valem 5 anos; trocar o `JWT_SECRET` exige
gerar as duas de novo.

## Chaves de um ambiente de teste

Algumas variáveis deixam o teste mais simples e não devem ficar assim na produção:

| Variável                         | Serviço          | Efeito                                                                                   |
| -------------------------------- | ---------------- | ---------------------------------------------------------------------------------------- |
| `GOTRUE_MAILER_AUTOCONFIRM=true` | `supabase-login` | quem se cadastra já entra, sem e-mail de confirmação (o Dockerfile mantém `false`)       |
| `CONVITE_COM_LINK=1`             | `web`            | o link do convite aparece uma vez na tela Equipe, para copiar e mandar por outro canal   |
| Chaves de teste do Turnstile     | `web`            | o anti-robô sempre aprova; troque pelas chaves de um widget real antes de abrir o acesso |
| `OPENAI_API_KEY` vazia           | `web`, `worker`  | o assistente e os textos saem do manual e dos modelos prontos                            |

As rotinas do pg_cron nascem desligadas. Num ambiente de teste, deixe desligadas as que mandam
mensagem ao cliente: `pedir-notas`, `varrer-avisos` e `conferir-whatsapp`. Use só dados de teste:
nada de XML real de cliente sem autorização do dono dos dados.

## Consulta no banco

Sem abrir porta, pelo terminal do próprio serviço:

```bash
railway ssh --service supabase-banco -- sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U supabase_admin -d postgres -c "select jobname, active from cron.job order by jobname"'
```

A senha fica dentro do contêiner; nada passa pela tela.

## Migrações

O banco não fica exposto. Para aplicar migração nova:

```bash
railway tcp-proxy create --service supabase-banco --port 5432
railway tcp-proxy list --service supabase-banco        # endereço e ID do proxy
pnpm exec supabase db push --remote="postgresql://postgres:<senha>@<endereço>/postgres" --yes
railway tcp-proxy delete <ID> --service supabase-banco --yes
```

A senha é a `POSTGRES_PASSWORD` do `supabase-banco`; leia direto para a variável da shell, sem
mostrar na tela. A conexão vai sem TLS (a imagem não tem certificado); a senha não trafega, porque a
autenticação é SCRAM.

A suíte pgTAP também roda contra este banco (`supabase test db supabase/testes --remote=... --yes`).
As duas asserções de
concorrência do `08_limite_de_requisicoes` não rodam aqui, porque o teste abre conexões pelo dblink
com a senha do banco local.

## Como atualizar

Cada serviço sobe de uma cópia limpa do commit, sem `.env`:

```bash
S=<pasta temporária>
git archive HEAD | tar -x -C "$S/web"
cp "$S/web/deploy/web/railway.json" "$S/web/railway.json"
railway up "$S/web" --path-as-root --service web --detach
```

- `worker`: igual, com `deploy/worker`.
- Motores: `git archive HEAD deploy/motores | tar -x -C "$S/motor-<motor>" --strip-components=2`
  e o `railway.json` de `<motor>/` copiado para a raiz da pasta.
- Supabase: `git archive HEAD deploy/supabase/<serviço>` (o portão leva também
  `supabase/templates`), com o `railway.json` do serviço copiado para a raiz da pasta.

Em cada serviço, a variável `RAILWAY_DOCKERFILE_PATH` aponta o Dockerfile: pelo `railway up`, o
Railway não lê o `dockerfilePath` do `railway.json`. O `PORT` também fica fixo em cada serviço,
porque o Railway injeta `8080` por padrão.
