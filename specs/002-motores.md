# Spec — Conforma · Motores oficiais

- ID: 002
- Autor (agente): Criador
- Data: 24/11/2026
- Tier: T2
- Status: aprovada (Portão 1, 24/11/2026), com o acréscimo "segurança em cada parte" pedido pelo Alberto no mesmo dia
- Branch: feat-motores   ·   Worktree: worktrees/conforma/feat-motores
- Tamanho: L · complexidade alta · paraleliza com a 001 depois do esqueleto do monorepo · depende de: esqueleto da 001

## Fase 0 — Kickoff

### Contexto

Todo número do Conforma vem dos motores da Receita: o regime regular (1.7.2) e o Simples Nacional (1.0.2). A prova do motor (`prova-motor/README.md`) mostrou que eles sustentam a tese.

Para virar produto falta isto:

- rodar em produção numa versão fixada e conhecida;
- ser chamado por um adaptador que não perde nem inventa nada;
- acompanhar as releases da Receita sem mudar análise antiga.

A Receita lançou 19 versões entre maio e novembro, e a 1.7.2 mudou arredondamento em centavos. Uma troca de versão sem regressão faria pendência aparecer ou sumir sem explicação.

### Perguntas e respostas

1. **Existe imagem ou jar pronto da Receita?**
   - Não. As releases do GitHub (`1.7.2` de 19/11/2026 e `1.0.2` de 20/11/2026) vêm sem anexo.
   - A imagem é construída a partir do código, na tag, conferindo o commit.
2. **Quem constrói a imagem?**
   - O Railway, pelo Dockerfile do nosso repositório, com os testes Maven pulados.
   - Os testes oficiais rodam no CI sobre o mesmo commit e a mesma imagem-base fixada por digest.
   - Assim não precisa de registro privado nem de mais um segredo no Railway.
3. **Quantas instâncias?**
   - Uma de cada.
   - A prova mediu de 125 a 200 notas por segundo por instância, e o mês de um escritório cabe em segundos.
   - Réplica fica para quando a fila mostrar espera.
4. **Como saber que a resposta é fiel?**
   - O adaptador lê a resposta com schema (Zod) e devolve o JSON bruto junto.
   - Um teste compara o bruto com a chamada direta, campo a campo.
   - Campo novo, estado novo ou campo sumido numa release falha alto, em vez de virar zero.
5. **O motor guarda dado do cliente?**
   - Não grava nada; a base dele é só leitura.
   - Mas o log de validação de XML pode trazer valor de campo. Um erro de padrão do XSD imprime o valor recusado, por exemplo um CPF mal formado.
   - Por isso o logger de XML do motor fica desligado e um teste confere o log.

### Opções consideradas

| Opção | Ganha | Perde | Decisão |
|---|---|---|---|
| Dockerfile no repo, build no Railway a partir da tag, commit conferido | Simples, sem registro, reproduzível com a imagem-base por digest | Build de alguns minutos a cada deploy do motor (raro) | **Escolhida** |
| Imagem construída no GitHub Actions e publicada no GHCR, deploy por digest | Mesma imagem testada vai para produção | Registro privado e credencial no Railway | Plano B, se o build no Railway der problema |
| API piloto pública da Receita | Zero infra | Sem SLA, e o dado do cliente sai da nossa infra | Descartada na spec 000 |
| Adaptador TypeScript num pacote usado pelo worker e pelo servidor web | Um contrato só, testável com o motor de verdade | Precisa acompanhar as releases | **Escolhida** |
| Serviço intermediário em Java na frente do motor | Tipos do próprio motor | Mais um serviço, mais um salto de rede | Fora |
| Vigia diária por GitHub Action, com PR candidato e promoção manual | Nada vai para produção sem regressão e sem o Alberto | Exige manter o corpus | **Escolhida** |

### Tech sugerida

- **Build:** Eclipse Temurin 25 (JDK no build, JRE no runtime), com base glibc e não Alpine, porque o `sqlite-jdbc` traz biblioteca nativa.
- **Motor:** Maven Wrapper do próprio repositório da Receita; Spring Boot 4.1 e SQLite somente leitura, como vêm.
- **Rede:** Railway com rede privada (`*.railway.internal`), sem domínio público.
- **Adaptador:** TypeScript no Node 24, `fetch` nativo com `AbortSignal.timeout`, Zod.
- **Dinheiro:** sem passar por `number`. O regime regular já devolve dinheiro como texto (`"56.76"`). Para o envio, e para qualquer campo numérico que vier como número, o leitor preserva o texto. A escolha entre o `context.source` do `JSON.parse` do Node 24 e uma biblioteca sem perda sai na Fase 3, com teste.
- **CI:** GitHub Actions com Docker Compose para subir os dois motores.

### Riscos

| Risco | Efeito | Resposta |
|---|---|---|
| Release muda contrato (campo renomeado, estado novo) | Análise errada em silêncio | Schema estrito no adaptador: campo desconhecido no estado ou no erro vira `CONTRATO` e a nota vai para "conferir à mão"; o golden da vigia mostra a mudança antes da promoção |
| Release muda centavos | Pendência aparece ou some | Golden por versão; o PR candidato mostra quantas respostas mudaram e em quanto |
| Build falha por indisponibilidade do Maven Central | Deploy do motor parado | A imagem em produção continua; o build é refeito; plano B é o GHCR |
| Partida lenta do Spring Boot | Primeiras chamadas lentas ou recusadas | Healthcheck com 15 s de carência e a chamada `aquecer()` do adaptador quando o worker sobe |
| Motor fora do ar | Nota marcada como certa sem conferência | O adaptador nunca devolve sucesso vazio: dá `INDISPONIVEL` e a análise fica "aguardando motor" (004) |
| Memória: cerca de 1 GB por motor | Custo e OOM | `-Xmx768m` e limite de 1 GB no Railway; medir na Fase 5 e ajustar |
| Log do motor com valor de campo do XML | CPF em log | Logger de XML desligado por variável de ambiente; teste que procura o CPF fictício no log |
| `/api/versao/status` do Simples compara com a URL do regime regular | Diz "desatualizado" sem estar | Nada do Conforma usa o `status`; a vigia lê as releases do GitHub |
| Docs do Simples 1.0.2 copiadas do regime geral | Contrato errado | Contrato tirado do código e dos testes, e coberto pelo corpus próprio do Simples |

### Segurança e LGPD

- **O que chega ao motor:**
  - O cálculo recebe valores, NCM/NBS, CST, classificação e município, sem campo de pessoa.
  - A validação de XML recebe a nota inteira, que pode ter CPF e, em NFS-e de saúde, dado sensível.
  - Por isso o motor roda só na nossa rede privada, sem domínio público, e nenhum terceiro recebe o XML.
- **Log:**
  - Logger `br.gov.serpro.rtc.domain.service.xml` em `OFF` nos dois motores.
  - O adaptador não loga corpo de requisição nem de resposta; só motor, rota, status, duração e código de erro.
- **Imagem:**
  - Usuário não-root (uid 10001).
  - Sistema de arquivos somente leitura, com `/tmp` gravável.
  - Sem shell de depuração exposto.
  - Rótulos com tag, commit e licença MIT da Receita.
- **Licença:** o `LICENSE` da Receita vai dentro da imagem, e a tela "Sobre" (005) dá o crédito.

### Segurança da parte (regra da spec 001)

| Parte | Quem chama | Por onde | Proteções |
|---|---|---|---|
| Motores | só o adaptador `MotorCalculo`, de dentro do worker ou do servidor web | rede privada do Railway (`*.railway.internal`) | sem domínio público; o motor não tem autenticação própria, por isso nada fora do projeto do Railway alcança a porta |

Proteções do adaptador:

- **Limite de saída:** 8 chamadas simultâneas por motor.
- **Timeout:** 10 s.
- **Tamanho:** XML acima de 5 MB é recusado antes do envio, e operação acima de 990 itens também (o máximo da NF-e).
- **Log:** só motor, rota, status, duração, código de erro e `idRequisicao`.
- **Rota pública:** nenhuma rota repassa chamada ao motor. A consulta de classificação da 009 passa pela `api/v1/publico` com o limite por IP da 001.
- **Guarda de CI:** só `packages/motor-receita` lê `MOTOR_REGIME_URL` e `MOTOR_SIMPLES_URL`.

## Fase 1 — Spec  ✅ [PORTÃO 1: Alberto aprova]

### Objetivo

Que o worker e o servidor web chamem os dois motores oficiais da Receita numa versão fixada, com resposta fiel ao centavo e a versão do motor e da base em toda resposta.

### Escopo (dentro)

1. **Imagens** (`deploy/motores/<motor>/Dockerfile` + `versao.env` com `TAG` e `COMMIT`):
   - Build em dois estágios: clonar a tag, conferir o commit, compilar e gerar o `calculadora-pro.db` com o Flyway.
   - O runtime leva só o JRE, o jar, o banco e o `LICENSE`.
   - Um estágio `teste` roda os testes Maven oficiais (no CI, não no Railway).
   - O build falha se o commit da tag não bater com o `versao.env`.
2. **Execução:**
   - `SPRING_PROFILES_ACTIVE=offline`, `--enable-native-access=ALL-UNNAMED`, `-Xmx768m`.
   - Porta de gestão por variável, sem actuator exposto.
   - Logger de XML desligado.
   - Healthcheck nas rotas de versão (`/api/calculadora/dados-abertos/versao` no regime regular, `/api/versao` no Simples), porque o `/actuator/health` responde 404 nos dois.
3. **Railway:**
   - Dois serviços, `motor-regime-regular` e `motor-simples`, com config as code (`railway.json`): Dockerfile, healthcheck com 15 s de carência, reinício em falha e 1 GB de limite.
   - Sem domínio público.
   - O worker e o web recebem `MOTOR_REGIME_URL` e `MOTOR_SIMPLES_URL` da rede privada.
4. **Local e CI:** `deploy/motores/compose.yml` sobe os dois com as mesmas variáveis. O `docs/motores.md` explica também o caminho sem Docker com o JDK portátil, como na prova.
5. **Porta** (`@conforma/dominio/motor`, puro): tipos de entrada e saída, estados, erros e versão. Ver "Contratos congelados".
6. **Adaptador** (`packages/motor-receita`):
   - Implementa a porta por HTTP.
   - Timeout de 10 s.
   - Até 2 novas tentativas, só em falha de rede, 502, 503 e 504, com espera de 200 ms e 800 ms. Todas as chamadas são cálculo puro, então repetir é seguro.
   - 422 vira erro de negócio sem nova tentativa; 400 vira `ENTRADA_INVALIDA` (bug nosso, com alerta).
   - Limite de 8 chamadas simultâneas por motor, configurável.
   - Leitura com schema e dinheiro sem `number`.
   - Versão em cache por 60 s, relida depois de erro de conexão.
   - Função `aquecer()`.
   - Erros do Simples lidos dos dois lugares: `erros` da operação e `motivoEstado` do item.
7. **Rotas NFS-e** que a prova mostrou necessárias: validar indicador × NBS, local da operação, indicadores e classificações admitidos por NBS. Ver "Contratos congelados".
8. **Corpus de regressão** (`packages/motor-receita/testes/corpus/`):
   - os 110 JSON de entrada oficiais do regime regular (`src/test/resources/entradas`), lidos do código clonado no commit fixado e não copiados;
   - as entradas de motor das 21 notas sintéticas da prova (10 NF-e e 11 NFS-e), geradas uma vez pelo harness;
   - um corpus do Simples com 12 operações sintéticas que cobrem `CALCULADO`, `NAO_CALCULADO` por cada motivo da prova, `VSN-003`, `VSN-019` (CRT 4) e `VSN-047`.
9. **Golden por versão:** `testes/golden/<motor>/<versao>/<caso>.json` guarda a resposta bruta de cada caso do corpus.
10. **Esteira:**
    - `.github/workflows/motores.yml` roda em PR que toca motor, porta ou adaptador. Ele constrói as imagens, roda os testes Maven oficiais, sobe os motores e roda a suíte de integração do adaptador (fidelidade, golden, log e carga).
    - `.github/workflows/vigia-motores.yml` roda todo dia às 6h (horário de Brasília) e por botão.
      - Se a release mais nova de um motor for diferente da fixada, a vigia monta a candidata, roda a mesma suíte e regenera o golden.
      - Depois abre um PR `motor/<motor>-<tag>` com o relatório: casos que mudaram, campos e maior diferença em centavos.
      - A suíte roda dentro da própria vigia, porque PR aberto pelo `GITHUB_TOKEN` não dispara outro workflow.
      - A promoção é o merge desse PR, no Portão 3.

### Não-escopo (fora)

- Ler o XML e montar a entrada do motor a partir da nota (003 e 004).
- Comparar declarado × recalculado e o catálogo de pendências (004). O gabarito das 21 causas é teste da 004.
- A tabela de alíquotas de referência de 2027 (004).
- Guardar a versão em cada análise (004). A 002 entrega a versão em toda resposta.
- DANFSe em WebAssembly (009).
- Promoção automática, réplicas e autoescala.
- CT-e, BP-e, NF3e e as rotas do motor que o MVP não usa.

### Critérios de aceite

1. Os dois motores sobem no Railway sem domínio público e respondem a versão fixada: regime regular `1.7.2` / base `V0073`, Simples `1.0.2` / base `V0073`, as duas de 09/11/2026.
2. O build falha se o commit da tag não bater. A imagem roda como não-root, com sistema de arquivos somente leitura.
3. Os testes Maven oficiais passam no CI sobre o commit fixado (hoje 1.314 + 376).
4. Os 110 casos oficiais e as 21 entradas da prova passam pelo adaptador com o bruto igual à chamada direta, campo a campo. Nenhum valor monetário passa por `number`.
5. O golden da versão fixada confere em todos os casos do corpus.
6. Os erros do motor chegam todos ao chamador:
   - 422 do regime regular vira erro com código e detalhe (por exemplo `REG-028`);
   - o Simples devolve os erros de `erros` e de `motivoEstado` no item certo (por exemplo `NAO_CALCULADO` / `CATIVSN_DESCONHECIDO`);
   - nenhuma resposta é descartada em silêncio.
7. Com o motor parado, o adaptador tenta de novo duas vezes e devolve `INDISPONIVEL`. Nunca devolve sucesso vazio.
8. Toda resposta de sucesso traz `versaoApp`, `versaoDb` e `dataVersaoDb` do motor que respondeu.
9. Depois da suíte, que envia um XML com CPF fictício mal formado, o CPF não aparece no log de nenhum motor.
10. 1.000 operações de 5 itens passam pelo adaptador em menos de 60 s no runner do CI, com 8 chamadas simultâneas.
11. Com uma tag nova de teste, a vigia abre um PR com o relatório de diferenças. Nada muda em produção sem o merge.
12. Os motores não respondem de fora do projeto do Railway: o teste chama o endereço público e recebe falha.
13. XML acima de 5 MB e operação acima de 990 itens são recusados pelo adaptador sem chamar o motor. As URLs dos motores só aparecem em `packages/motor-receita` (guarda de CI).

### Contratos congelados

```ts
// @conforma/dominio/motor — puro, sem fetch, sem env
export type Decimal = string;                        // "1234.56"; nunca number
export type NomeMotor = 'regime-regular' | 'simples-nacional';

export interface VersaoMotor {
  motor: NomeMotor;
  versaoApp: string;                                 // "1.7.2"
  versaoDb: string;                                  // "V0073"
  dataVersaoDb: string;                              // "2026-11-09"
}

export type EstadoItem =                             // união dos dois motores; valor fora da lista = erro CONTRATO
  | 'CALCULADO' | 'CALCULO_SIMULADO' | 'NAO_CALCULADO'
  | 'NAO_IMPLEMENTADO' | 'INCONSISTENCIA_ENTRADA' | 'FALHA_TECNICA';

export interface ErroMotor {
  tipo: 'NEGOCIO' | 'ENTRADA_INVALIDA' | 'INDISPONIVEL' | 'CONTRATO';
  codigo: string;                                    // REG-028, VSN-019, CATIVSN_DESCONHECIDO, MOTOR_INDISPONIVEL...
  mensagem: string;                                  // texto do motor, sem valor de campo do XML
  item?: number;                                     // nItem / nObj quando o erro é do item
  campo?: string;                                    // ponteiro do motor (ncm, nbs, cst, cClassTrib...)
}

export type Resposta<T> =
  | { ok: true; dados: T; versao: VersaoMotor; duracaoMs: number }
  | { ok: false; erro: ErroMotor; erros: ErroMotor[]; versao?: VersaoMotor }; // erro é erros[0]; todos já saneados

export interface Tributo { aliquota: Decimal; aliquotaEfetiva: Decimal; valor: Decimal }

export interface ItemCalculado {
  numero: number;
  estado: EstadoItem;
  erros: ErroMotor[];                                // vazio quando calculou
  cst?: string; cClassTrib?: string;
  baseCalculo?: Decimal;
  ibs?: Tributo;                                     // Simples: só este; regime regular: ibsUf + ibsMun somados
  ibsUf?: Tributo; ibsMun?: Tributo; cbs?: Tributo;  // no Simples, ibsUf e ibsMun ficam ausentes
  impostoSeletivo?: { valor: Decimal };
}

export interface Calculo {
  itens: ItemCalculado[];
  totais: { baseCalculo: Decimal; ibsUf: Decimal; ibsMun: Decimal; ibs: Decimal; cbs: Decimal; impostoSeletivo: Decimal };
  erros: ErroMotor[];                                // erros da operação
  bruto: unknown;                                    // JSON do motor como veio; vira a memória de cálculo (006)
}

export interface MotorCalculo {
  versao(motor: NomeMotor): Promise<Resposta<VersaoMotor>>;
  aquecer(): Promise<void>;
  calcularRegimeGeral(op: OperacaoRegimeGeral): Promise<Resposta<Calculo>>;  // /observabilidade/regime-geral
  calcularSimples(op: OperacaoSimples): Promise<Resposta<Calculo>>;          // /observabilidade/simples-nacional
  baseNfe(e: EntradaBaseNfe): Promise<Resposta<{ base: Decimal; bruto: unknown }>>;
  baseNfse(e: EntradaBaseNfse): Promise<Resposta<{ baseRegimeGeral: Decimal | null; baseSimples: Decimal | null; avisos: string[]; bruto: unknown }>>;
  validarXml(xml: string, tipo: 'nfe' | 'nfce' | 'nfse', subtipo: 'nota' | 'grupo'): Promise<Resposta<{ valido: boolean; erros: ErroMotor[] }>>;
  validarIndicadorNfse(e: { cTribNac?: string; cIndOp: string; cClassTrib: string; nbs: string; data: string }): Promise<Resposta<{ valido: boolean }>>;
  localDaOperacaoNfse(cIndOp: string, data: string): Promise<Resposta<{ codigoLocalIncidencia: string; localIncidencia: string }>>;
  indicadoresNfse(nbs: string, data: string): Promise<Resposta<{ cIndOp: string; descricao: string }[]>>;
  classificacoesNfse(nbs: string, data: string): Promise<Resposta<{ cst: string; cClassTrib: string; descricao: string }[]>>;
}
```

- **Mudança na porta (24/11/2026):** a prova do adaptador contra os motores 1.7.2 e 1.0.2 mostrou quatro pontos que o contrato inicial não cobria.
  - `baseRegimeGeral` e `baseSimples` de `baseNfse` são `Decimal | null`: o motor devolve nulo quando a base não se aplica.
  - `ItemCalculado` ganha `ibs?: Tributo`. O Simples preenche só `ibs` e deixa `ibsUf` e `ibsMun` ausentes (nunca "0.00"). O regime regular preenche os três, com `ibs` igual a `ibsUf` + `ibsMun` (alíquota, alíquota efetiva e valor somados em inteiros, sem number).
  - A falha de `Resposta<T>` ganha `erros: ErroMotor[]`, todos saneados, com `erro` igual ao primeiro. O 422 do motor pode trazer vários erros, e a mensagem de `erro` não lista mais "mais N: códigos".
  - Total ausente vale "0.00" no regime regular; no Simples, total que nenhum item calculou é `null` ("não se aplica") em `baseCalculo`, `ibs`, `cbs` e `impostoSeletivo`, e item que tem o tributo com o total sem ele, ou item `CALCULADO` sem `vBC` ou sem o par de CBS (e de IBS, se tem IBS), vira `CONTRATO` (corrigido na revisão de 24/11/2026).
- **Entradas** (`OperacaoRegimeGeral`, `OperacaoSimples`, `EntradaBaseNfe`, `EntradaBaseNfse`): espelham o JSON do motor campo a campo, com os mesmos nomes, e dinheiro em `Decimal`.
  - Os campos estão em `prova-motor/README.md`.
  - A partir de 2027, `aliquotasNominais` é obrigatório no regime regular e o resultado vem `CALCULO_SIMULADO`.
- **Ambiente:** `MOTOR_REGIME_URL` e `MOTOR_SIMPLES_URL` (obrigatórias; o adaptador falha ao subir sem elas), `MOTOR_TIMEOUT_MS` (10000), `MOTOR_CONCORRENCIA` (8).

### Testes esperados

- **Unitários do adaptador** (motor simulado):
  - 200 lido certo, com dinheiro preservado em texto;
  - 422 do regime regular vira `NEGOCIO` com código;
  - 422 do Simples (`VSN-019`) vira erro;
  - item `NAO_CALCULADO` com `motivoEstado` vira erro no item;
  - estado desconhecido vira `CONTRATO`;
  - campo obrigatório sumido vira `CONTRATO`;
  - 503 duas vezes e depois 200 dá sucesso;
  - três 503 dão `INDISPONIVEL`;
  - timeout dá `INDISPONIVEL`;
  - 400 dá `ENTRADA_INVALIDA` sem nova tentativa;
  - o limite de concorrência segura a nona chamada;
  - o cache de versão expira e é relido depois de erro de conexão;
  - o adaptador não sobe sem as URLs.
- **Integração** (motores de verdade, CI): fidelidade dos 110 oficiais e das 21 da prova, golden de todo o corpus, corpus do Simples, CPF fora do log, carga de 1.000 operações e `aquecer()`.
- **Imagem:** o build com `COMMIT` errado falha; o processo roda como uid 10001; gravar fora de `/tmp` falha; a rota de versão responde depois de no máximo 15 s.
- **Vigia:** com tag falsa apontando para o commit atual, gera relatório "0 casos mudaram"; com um golden alterado de propósito, aponta o caso e o campo.

### Fronteira de arquivos

- **Escreve:**
  - `deploy/motores/**` (Dockerfiles, `versao.env`, `compose.yml`, `railway.json`);
  - `packages/dominio/src/motor/**`;
  - `packages/motor-receita/**` (adaptador, testes, corpus, golden, script de relatório);
  - `.github/workflows/motores.yml` e `.github/workflows/vigia-motores.yml`;
  - `docs/motores.md`.
- **Exceção à fronteira:** o `.env.example` da raiz leva o bloco de motores (`MOTOR_*`), com as portas de host do compose (18080 e 18082), como recomenda o `docs/motores.md`.
- **Não escreve:** raiz do repositório, `apps/**`, `supabase/**`, `packages/dominio/package.json` e `packages/dominio/src/cnpj/**` (são da 001). O `pnpm-workspace.yaml` da 001 já inclui `packages/*`.

## Fase 2 — Exploração

Achados da prova (detalhe em `prova-motor/README.md` e na spec 000, Fase 2) e conferências de 24/11/2026:

- **Tags e commits:** `1.7.2` = `32df7196356e81f2df08e6023fc2b6dbc48036d3` (regime regular) e `1.0.2` = `f90b6525e6d5823e784baecfc6fef0ad2f04b74f` (Simples). As releases não têm anexo.
- **Respostas de versão:**
  - regime regular: `{ambiente:"offline", versaoApp:"1.7.2", versaoDb:"V0073", dataVersaoDb:"2026-11-09", ...}`;
  - Simples: `{versaoApp:"1.0.2", versaoDb:"V0073", dataVersaoDb:"2026-11-09", arquivoDb:"calculadora-pro.db", ambiente:"offline"}`.
- **Status do Simples:** o `/api/versao/status` do Simples compara com a URL do regime regular (`versaoAplicacaoRemota: "1.7.2-..."`) e responde `aplicacaoAtualizada: false` sem estar desatualizado.
- **Estados por item:** `EstadoItemEnum` do regime regular (`CALCULADO`, `NAO_IMPLEMENTADO`, `INCONSISTENCIA_ENTRADA`, `FALHA_TECNICA`, `CALCULO_SIMULADO`) e `EstadoItemSimplesEnum`, que acrescenta `NAO_CALCULADO`. Os motivos do Simples estão em `MotivoNaoCalculoSimplesEnum`, por exemplo `CATIVSN_AUSENTE`, `CATIVSN_DESCONHECIDO`, `ANEXO_SEM_ALIQUOTA_CBS` e `REGIME_SOMENTE_RECEITA`.
- **Dinheiro:** a observabilidade do regime regular devolve dinheiro como texto (`"vCBS": "56.76"`).
- **Log:** o erro de XSD é logado com stack trace pelo `XmlService`, e um erro de padrão traria o valor recusado. Por isso o logger fica desligado.
- **Casos oficiais:** os 110 JSON de entrada do regime regular estão em `src/test/resources/entradas` (validações, cálculos corretos, compras governamentais, arredondamento, tipo de documento). O Simples monta as entradas no código Java dos testes, por isso o corpus do Simples é nosso.
- **Nesta máquina:** a porta 9101 é do Zebra Browser Print e o "í" do caminho quebra o Mockito nos testes Maven. Nada disso existe no Linux do CI e do Railway.

## Fase 3 — Plano + TDD  ✅ [PORTÃO 2: Alberto aprova]

### Como o trabalho anda

- **Quando começa:** depois do merge do esqueleto (passo 0 da 001), em `feat-motores`, na worktree `worktrees/conforma/feat-motores`.
- **Commits:** um por caminho, com o teste vermelho antes.
- **Docker:** esta máquina não tem Docker, então os testes de imagem e de integração rodam no CI. Localmente, os motores sobem com o JDK portátil, como na prova.
- **Agentes:**
  - `dev-backend`: passos 1, 3 e 4;
  - `infra-railway`: passos 2 e 6, mais as Actions do passo 5;
  - `qa-e2e`: confere o passo 4;
  - Codex: revisão.

### Passos e testes (vermelho → verde)

| # | Passo | Testes que nascem vermelhos | Quem |
|---|---|---|---|
| 1 | **Porta e adaptador** (`@conforma/dominio/motor`, `packages/motor-receita`) contra um motor simulado (servidor HTTP local no teste) | `adaptador.test.ts`: as treze situações de "Testes esperados", mais dinheiro sem `number` na ida e na volta, XML acima de 5 MB e 991 itens recusados sem chamada | dev-backend |
| 2 | **Imagens:** Dockerfiles, `versao.env`, estágio `teste`, `compose.yml`, `railway.json`, logger de XML desligado, uid 10001, sistema de arquivos somente leitura | `imagem.yml` no CI: `COMMIT` errado faz o build falhar, `id -u` = 10001, gravar fora de `/tmp` falha, versão responde em até 15 s, testes Maven oficiais verdes | infra-railway |
| 3 | **Corpus:** script que extrai do harness da prova as entradas de motor das 21 notas; 12 operações do Simples; leitor dos 110 oficiais no commit fixado | `corpus.test.ts`: o corpus tem 110 + 21 + 12 casos e cada um passa no schema de entrada | dev-backend |
| 4 | **Suíte de integração** com os motores de verdade: fidelidade, golden da versão fixada, CPF fora do log, carga de 1.000 operações, `aquecer()` | `integracao/*.test.ts` (rodam só com `MOTOR_*_URL` definidas, no CI depois do `compose up`) | dev-backend, qa-e2e |
| 5 | **Esteira:** `motores.yml` e `vigia-motores.yml`, com o script de relatório de diferenças | `relatorio.test.ts`: golden igual dá "0 casos mudaram"; um golden alterado aponta caso e campo; disparo manual da vigia com tag falsa | infra-railway |
| 6 | **Railway:** serviços `motor-regime-regular` e `motor-simples` no projeto `conforma`, ligados ao repositório (pasta `deploy/motores/<motor>`), sem domínio, 1 GB, healthcheck | conferência pós-deploy: versão esperada nos dois, endereço público inexistente, uso de memória medido e anotado na spec | infra-railway |

### Dependências

- **Da 001:** só o esqueleto (passo 0).
- **Para a 004:** o contrato da porta, que fica congelado nesta spec.
- **Custo:** o passo 6 é o primeiro com custo recorrente no Railway, dois serviços de cerca de 1 GB cada. O valor real aparece no painel depois de 24 h e fica anotado aqui.

## Fase 5 — Execução

_A preencher._

## Fase 6 — Revisão (Revisor / Codex)

_A preencher._

## Fase 7 — Merge  ✅ [PORTÃO 3: Alberto aprova]

_A preencher._
