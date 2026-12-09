# Motores da Receita

O Conforma calcula CBS e IBS com os dois motores oficiais da Receita Federal (licença MIT): regime regular e Simples Nacional. Não existe imagem pronta da Receita; a imagem é construída da tag, e o build falha se o commit da tag não for o fixado.

## Versão fixada

`deploy/motores/versao.env` guarda a tag e o commit de cada motor. É a única fonte da versão.

| Motor            | Tag   | Porta do motor | Versão (health check)                   |
| ---------------- | ----- | -------------- | --------------------------------------- |
| regime regular   | 1.7.2 | 8080           | `/api/calculadora/dados-abertos/versao` |
| Simples Nacional | 1.0.2 | 8082           | `/api/versao`                           |

Não use o `/api/versao/status` do Simples: ele compara com o endereço do regime regular e diz "desatualizado" sem estar.

## Construir

O contexto de build é `deploy/motores`, porque os Dockerfiles leem o `versao.env`.

```bash
cd deploy/motores
docker build -f regime-regular/Dockerfile -t conforma/motor-regime-regular:local .
docker build -f simples-nacional/Dockerfile -t conforma/motor-simples-nacional:local .
```

O build tem quatro etapas: clona a tag e confere o commit, compila com Maven, gera o `calculadora-pro.db` com o Flyway e monta o runtime só com JRE, jar, banco e `LICENSE`. O Simples não traz os scripts do banco; eles vêm do repositório do regime regular, na tag fixada. Imagens-base (Temurin 25, glibc) fixadas por digest.

Para provar que o commit é conferido: `--build-arg COMMIT=0000000000000000000000000000000000000000` faz o build falhar.

## Testar

O estágio `teste` roda os testes Maven oficiais (1.314 no regime regular, 376 no Simples):

```bash
docker build --target teste -f regime-regular/Dockerfile .
docker build --target teste -f simples-nacional/Dockerfile .
```

No Railway não roda: o estágio padrão é o `runtime`.

## Rodar

```bash
cd deploy/motores
docker compose --env-file versao.env up -d --build --wait
curl localhost:18080/api/calculadora/dados-abertos/versao
curl localhost:18082/api/versao
docker compose down
```

Para a integração local, copie as portas para o `.env` (o `.env.example` já traz `MOTOR_REGIME_URL=http://localhost:18080` e `MOTOR_SIMPLES_URL=http://localhost:18082`).

Portas de host: 18080 (regime regular) e 18082 (Simples), só em 127.0.0.1. O compose roda com sistema de arquivos somente leitura, `/tmp` em tmpfs com `exec` (o driver do SQLite extrai uma biblioteca nativa para lá) e limite de 1 GB. O processo é o uid 10001. A imagem sozinha já é somente leitura para esse uid: `docker run --rm --entrypoint sh <imagem> -c 'touch /app/x'` precisa falhar mesmo sem `--read-only`, e o CI confere isso.

Variáveis de ambiente do adaptador: `MOTOR_REGIME_URL` e `MOTOR_SIMPLES_URL`. Localmente, `http://localhost:18080` e `http://localhost:18082`. No Railway, o endereço da rede privada (`*.railway.internal`), sem domínio público.

## Dado pessoal

O logger `br.gov.serpro.rtc.domain.service.xml` fica em `OFF` nas duas imagens (`LOGGING_LEVEL_BR_GOV_SERPRO_RTC_DOMAIN_SERVICE_XML`). Sem isso, o erro de XSD vai para o log com o valor recusado, que pode ser um CPF. Atenção: a resposta 422 do `/xml/validate` também traz o valor recusado na mensagem; quem chama não pode logar nem repassar esse texto.

## Atualizar a versão

A vigia (`.github/workflows/vigia-motores.yml`) roda todo dia às 6h de Brasília e por botão. Quando a release mais nova de um repositório da Receita é maior que a fixada, ela:

1. atualiza o `versao.env` com a tag e o commit;
2. constrói a imagem e roda o estágio `teste`;
3. sobe o compose e confere as versões;
4. clona o regime regular na tag fixada, confere o commit e aponta `ENTRADAS_OFICIAIS_DIR` para as entradas oficiais;
5. gera o golden da versão nova (`golden:gerar`) e o relatório de diferenças contra o golden da versão fixada (`golden:relatorio`: casos, campos e centavos);
6. roda `pnpm --filter @conforma/motor-receita test:integracao` contra o compose;
7. grava os logs dos motores e roda a sonda de CPF (`deploy/motores/sonda-log.sh`), que falha se o teste for pulado ou se o CPF fictício aparecer, com ou sem máscara;
8. abre o PR `motor/<motor>-<tag>` com o golden novo e o relatório no corpo, um PR por motor e mesmo que o outro tenha falhado. Se alguma etapa falhou, o PR sai como rascunho.

Se um PR anterior não chegou a abrir, o ramo já está no remoto: a vigia confere com `git ls-remote --heads` e só abre o PR, sem empurrar de novo.

### Permissão das Actions para abrir PR

A vigia abre PR com o `GITHUB_TOKEN`. No repositório, ligue **Settings > Actions > General > Workflow permissions > Allow GitHub Actions to create and approve pull requests**. Sem essa opção, o push do ramo funciona e o `gh pr create` falha. Em conta de organização, a opção também precisa estar liberada na organização.

Para ver a diferença à mão, depois de gerar o golden da versão nova:

```bash
pnpm --filter @conforma/motor-receita golden:relatorio regime-regular 1.7.2 1.7.3
```

Atualizar à mão: edite o `versao.env` (tag e commit de 40 caracteres), construa, rode o estágio `teste` e a suíte de integração, e abra o PR. Nada vai para produção sem o merge.

A base do Simples vem dos scripts do regime regular. Por isso, uma tag nova do regime regular muda também a base da imagem do Simples.

## Railway

Dois serviços, `motor-regime-regular` e `motor-simples`, sem domínio público, cada um com seu `railway.json` em `deploy/motores/<motor>/`:

- diretório raiz do serviço: `deploy/motores`;
- arquivo de configuração: `/deploy/motores/<motor>/railway.json`;
- variável `PORT`: `8080` no regime regular e `8082` no Simples (o health check do Railway usa essa porta);
- o motor escuta em todas as interfaces, o que inclui a rede privada IPv6 do Railway.
