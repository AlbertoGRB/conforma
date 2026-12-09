# Spec — Conforma · Análise de notas

- ID: 004
- Autor (agente): Criador
- Data: 24/11/2026
- Tier: T2
- Status: aprovada nos Portões 1 e 2 em 25/11/2026; as decisões sem resposta na tabela ficam como a recomendação
- Branch: feat-analise   ·   Worktree: worktrees/conforma/feat-analise
- Tamanho: XL · complexidade alta · paraleliza por dentro (leitor 2 ∥ banco ∥ domínio puro; depois o worker; as rotas começam quando o contrato estiver na `main`) · depende de: 002 e 003 (e 001 e 008, pela conta e pelos clientes) · libera: 005, 006, 007, 013 e 018

## Fase 0 — Kickoff

### Contexto

Hoje o Conforma lê, separa e guarda as notas (003), mas nenhuma nota é conferida. A 004 é o coração do produto e a primeira feature do piloto com um contador. O critério do piloto, na spec 000, é o contador concordar com 9 de cada 10 pendências apontadas.

Esta spec entrega o que fica entre a nota lida e as telas:

- a nota lida vira a entrada dos dois motores da Receita;
- o que a nota declara é comparado com o que o motor calcula;
- a diferença vira pendência, com código estável, valor, orientação e a versão do motor;
- pendências da mesma origem formam uma **causa** ("1 ajuste resolve 6 notas");
- o escritório vê quais notas faltam;
- o placar (conformidade, abertas, corrigidas) sai pronto para o painel e para o PDF.

As telas (005), o detalhe da nota e o aviso (006) e o relatório (007) são escritas depois, em cima do contrato congelado aqui.

A regra que governa tudo é a do produto: **só vira pendência o que o motor, ou uma conta sobre os valores da própria nota, prova.** O resto é "não apurado", com o motivo. Uma nota que não foi conferida nunca aparece como certa, e uma pendência falsa derruba o critério de 9 em 10.

### O que foi medido, e o que ainda falta medir

| Número | De onde vem | Reproduzir |
|---|---|---|
| 21 de 21 notas sintéticas com exatamente a causa esperada (10 NF-e e 11 NFS-e) | prova do motor | `python -I harness/conferir.py amostras/sinteticas` |
| NF-e de 5 itens: 7 chamadas por nota, de 112 a 140 notas por segundo (8 threads) | prova do motor | `conferir.py amostras/carga --threads 8` |
| NFS-e: 5 chamadas por nota, de 143 a 207 notas por segundo | prova do motor | `conferir.py amostras/carga-nfse --threads 8` |
| O mês de um escritório de 3.482 notas cabe em menos de 30 s numa instância | prova do motor | idem |
| Chamada ao motor: mediana de 5 ms, p95 de 10 a 16 ms | prova do motor | idem |
| **Ainda não medido:** a nota de 990 itens (o maior caso da NF-e), com cerca de 992 chamadas | — | teste da spec (critério 14) |
| **Ainda não medido:** taxa de nota sem pendência, taxa de "não apurado" e taxa de discordância do contador | depende do lote real, que espera a autorização do dono dos dados | consultas do piloto, guardadas fora do repositório público, escritas no passo 9 do plano e rodadas no piloto |

Nenhum número sobre a carteira de um escritório real é afirmado aqui. A média esconde o defeito, então as consultas do piloto medem o **maior cliente** e o **maior lote**, e não o cliente médio.

### Perguntas e respostas

1. **Que resultado uma análise pode ter?**
   - `conforme`: tudo o que a nota traz foi conferido e bateu.
   - `com_pendencia`: pelo menos uma pendência provada.
   - `nao_apurado`: alguma parte não pôde ser conferida, com o motivo. Nunca aparece como conforme.
   - `fora_da_reforma`: o motor respondeu REG-028 (tipo de documento fora de vigência).
   - Cancelada, recebida (011) e emitida antes de 2026 não entram na fila (003) e não têm análise.
2. **Como a nota vira a operação do motor?** Campo a campo, na seção "Entrada do motor". O que a prova mandava ao motor continua igual. Onde a nota lida da 003 não tem o campo, a spec pede o campo ao leitor (versão 2.0.0) e não adivinha.
3. **Qual a tolerância de arredondamento?** Zero. Diferença de um centavo é uma pendência própria (`arredondamento_um_centavo`, severidade "revisar"), que o contador ignora de uma vez só pela causa. A justificativa está em "Comparação".
4. **O que é uma causa?** O conjunto de pendências do mesmo cliente, do mesmo código do catálogo e da mesma "chave da causa": um texto curto feito só de códigos e alíquotas (nunca valor em reais nem nome), que identifica o que está errado no cadastro do ERP. Uma causa baixa as notas dela de uma vez.
5. **O que é "nota faltando"?** Dois avisos, que não são pendência de nota: buraco na numeração de NF-e e NFC-e, e cliente que costuma emitir e não tem nota no mês.
6. **Como não perder nota?** A fila `analises` acelera; uma rotina de varredura é a rede de segurança. Nota lida que ficou sem análise (motor fora do ar, conta suspensa, cliente pausado) é reenfileirada sozinha e aparece como "sem análise" no resumo, nunca some.
7. **E quando o motor muda de versão?** A análise grava a versão. Análise antiga não muda, a nova entra ao lado. A 004 só guarda a versão e deixa pronta a pergunta "esta análise é de versão antiga?". Avisar "a Receita mudou a regra" é a 018.
8. **Quem muda o estado de uma pendência?** Dono e analista corrigem, ignoram (com motivo da lista) e reabrem. Leitura só vê. O sistema fecha sozinho a pendência que a reanálise não encontra mais e a da nota cancelada.
9. **O que o leitor da 003 precisa dar a mais?** Seis campos, listados em "Contratos congelados". É o único ponto em que a 004 mexe na pasta da 003, e entra pela regra da própria 003: campo novo, versão nova do leitor.

### Opções consideradas

| Decisão | Opção | Ganha | Perde | Escolha |
|---|---|---|---|---|
| Onde mora a causa | A. Agrupar na leitura (`group by`) | Nada a manter | Baixar a causa vira "baixar N linhas" sem identidade; sem histórico; contagens caras no painel | |
| | B. Tabela `causa` com contagens | Baixa em um clique, desfazer, ordenar por valor | Manter as contagens nas funções | **B** |
| Histórico da análise | A. Regravar a análise da nota | Simples | Troca de versão altera análise antiga (fere o critério 3 da 000) | |
| | B. Uma linha por análise, só inclusão, e um ponteiro "atual" | Auditoria e base da 018 | Mais linhas | **B** |
| Chamadas ao motor | A. Função de domínio que recebe a porta `MotorCalculo` | Testa com motor simulado, sem rede; a regra fica no domínio | Domínio assíncrono (só pela porta) | **A** |
| | B. Regra no worker | Menos camadas | Regra misturada com fila e banco | |
| Imposto sobre qual base | A. Recalcular sobre a base que o motor calculou | Um erro de base vira três pendências | Mistura causas | |
| | B. Recalcular sobre a base **declarada** e conferir a base à parte | Cada erro gera uma pendência só (a prova fez assim) | Duas chamadas | **B** |
| Alíquota de 2027 | A. Usar a alíquota declarada (como a prova) | Nada a manter | Alíquota errada não é detectável | |
| | B. Tabela de referência com vigência, e a declarada como reserva | Detecta; com `simulado` e severidade limitada | Alguém mantém a tabela | **B** |
| Memória de cálculo | A. Guardar de todo item | Detalhe completo | Cresce com o volume | |
| | B. Guardar só do item com pendência ou não apurado; dos demais, só os números | Volume controlado | Item conforme não mostra a memória | **B** |

### Tech sugerida

Nenhuma dependência nova. Zod 4 (`z.strictObject`), pgmq, Postgres com RLS e o adaptador `@conforma/motor-receita` já estão fixados nas specs 001 a 003, e por isso não houve consulta ao Context7.

### Riscos

| Risco | Efeito | Resposta |
|---|---|---|
| Pendência falsa | Derruba a confiança e o critério de 9 em 10 | Princípio da prova; "não apurado" para o que não é coberto; motivo `erro_do_conforma` mede a discordância |
| "Não apurado" alto demais | O produto parece vazio | O motivo é contado por código; a primeira rodada do piloto diz qual grupo cobrir a seguir |
| Motor fora do ar vira "conforme" | Nota errada passa | Falha de motor nunca grava análise: a mensagem volta para a fila; só `CONTRATO` e `ENTRADA_INVALIDA` viram "não apurado", com alerta |
| Release do motor muda centavos | Pendência aparece ou some | Versão gravada em cada análise; análise antiga intocada; a 018 explica a mudança |
| Versão do motor muda no meio de uma nota | Análise com duas versões | Todas as respostas da nota têm de trazer a mesma versão; senão a nota é refeita |
| Mensagem entregue duas vezes (pgmq entrega pelo menos uma vez) | Análise e pendência duplicadas | Chave única por nota, regras, versão do motor e entrada |
| Uma nota de 990 itens | Análise lenta | Chamadas da nota em paralelo (limite do adaptador); teto de 200 pendências por nota; teste do maior caso |
| Lote de 5.000 notas de um escritório atrasa os outros | Fila injusta | Medida no critério 13; se doer, entra prioridade por escritório (fora do MVP) |
| Dado pessoal na pendência | Infração da LGPD | `dados` da pendência só aceita campos da lista (Zod estrito); nome, descrição e XML nunca entram; sonda de CPF e nome |
| Tabela de 2027 com valor errado | Pendência falsa em 2027 | Pendência de alíquota em 2027 só como "revisar" e "simulado"; sem linha vigente, usa a declarada e diz "alíquota não verificada" |
| Leitor 2.0.0 atrasa | A 004 não fecha | É o passo 1 e roda em paralelo com o banco; sem ele, nota vira "não apurado: leitor desatualizado" e nunca "conforme" |

### Segurança e LGPD

- **Que dado a análise toca:**
  - a nota lida (`nota.lida`), que já não tem CPF nem texto livre de NFS-e (003);
  - o XML do Storage, **só** para a conferência de leiaute (`validarXml`), com o worker enviando ao motor na rede privada;
  - o cadastro do cliente (situação, e agora atividade e alíquota do Simples).
- **Todo XML é potencialmente sensível** (art. 11): NFS-e de clínica para pessoa física pode ligar CPF a atendimento de saúde. Por isso:
  - o XML não vai para nenhum terceiro; o motor roda na nossa rede privada, sem domínio público (002);
  - o worker não loga XML, trecho de XML, chave inteira, razão social nem descrição de item. Só id, código do catálogo, código do motor, contagem e duração;
  - a mensagem do motor só é guardada para `xml_fora_do_leiaute` (posição do erro), já saneada pelo adaptador (`mensagemDeXml`). Nos demais casos fica só o **código** do motor.
- **Pendência e causa nunca guardam CPF, nome de pessoa nem trecho do XML.** O campo `dados` aceita só: códigos fiscais (NCM, NBS, CST, cClassTrib, cIndOp), alíquotas, municípios por código IBGE, nome do campo, listas de códigos admitidos, o código do motor e a mensagem de leiaute saneada. Um esquema Zod estrito valida antes de gravar, e o banco recusa `dados` com mais de 4 KB.
- **Base legal e retenção:** as mesmas da 000 (execução de contrato e obrigação legal do escritório, art. 7º, II e V). O XML some no prazo da 003; análise, pendência e causa ficam, sem CPF, como a nota lida.
- **Quem lê e escreve:**

| Dado | Lê | Escreve |
|---|---|---|
| `analise`, `analise_atual`, `causa`, `pendencia`, `nota_faltando` | qualquer membro do escritório | só funções (worker e as ações da pessoa); nenhuma escrita direta |
| `config_simples_cliente`, `aliquota_simples_cliente` | qualquer membro | dono e analista, por função |
| `aliquota_referencia` (global) | qualquer pessoa logada | ninguém pela API; o Alberto, por migração |
| Notas e motores | — | só o worker, com `service_role`, pelo adaptador |

- **Nada de IA aqui.** A IA da 017 recebe `codigo`, `titulo`, `orientacao`, campos e marcadores; os textos do catálogo não têm algarismos para a guarda da 017 não recusar o aviso. Quem monta o pedido é a 006.

## Fase 1 — Spec  ⏳ [PORTÃO 1: Alberto aprova]

### Objetivo

Que toda nota lida seja conferida com o motor oficial, vire (ou não) pendência agrupada por causa, com valor, orientação e versão do motor, e que as telas, o aviso e o relatório trabalhem em cima disso sem nunca mostrar como certa uma nota que não foi conferida.

### Escopo (dentro)

1. **Entrada do motor** para NF-e, NFC-e e NFS-e (regime regular) e para NF-e e NFC-e do Simples.
2. **Comparação** declarado × motor, com as conferências próprias da NFS-e.
3. **Catálogo de pendências** com 12 códigos estáveis.
4. **Resultado da nota** e a lista de "não apurado" com motivo.
5. **Causas:** agrupamento, baixa em um clique, ignorar com motivo, reabrir, e os estados.
6. **Nota faltando:** buraco de numeração e cliente sem nota no mês.
7. **Execução:** consumidor da fila `analises` com 8 laços, idempotência, varredura, reanálise e a versão guardada.
8. **Métricas** do painel e do relatório: conformidade, abertas, corrigidas, valor em jogo.
9. **API `v1-analise.ts`** para a 005, a 006 e a 007.
10. **Configuração do Simples por cliente:** atividade (`cAtivSN`) e alíquota efetiva por competência.
11. **Tabela de alíquotas de referência** para 2027 em diante.
12. **Leitor 2.0.0** (ponto de contato com a 003): os seis campos que a entrada do motor exige.

### Não-escopo (fora)

- Telas, aviso ao cliente, texto da IA e PDF: 005, 006, 007, 013, 017.
- "A Receita mudou a regra" e a reanálise automática por versão: 018. A 004 só grava a versão.
- Alíquota efetiva do Simples a partir do PGDAS-D, DAS × híbrido: 012.
- Nota recebida e crédito: 011. Regras do cliente e sugestão de classificação: 015.
- Ligar a nota reemitida à nota antiga. Uma nota reemitida tem chave nova e a pendência da antiga é baixada pelo contador.
- Conferir a assinatura (003) e a cadeia ICP-Brasil (010).
- Os grupos que a prova deixou de fora (ver "O que não vai ao motor"): viram "não apurado".
- Tela de edição da tabela de referência. Ela é alimentada por migração.
- Prioridade entre escritórios na fila.

### Entrada do motor

A nota lida (`nota.lida`) é a única fonte. Dinheiro, alíquota e quantidade seguem como texto (`Decimal`), nunca `number`. Cada chamada vai pelo adaptador, que já limita a 8 chamadas simultâneas por motor, repete só falha de rede e responde sempre com a versão do motor.

**Regime regular, NF-e (55) e NFC-e (65)**, uma operação por nota (`calcularRegimeGeral`) e uma `baseNfe` por item:

| Campo do motor | Vem de |
|---|---|
| `id` | `nota.id` (o id do Conforma; nunca a chave de acesso) |
| `versao` | `"1.0.0"` fixo, como na prova e no `aquecer()` |
| `dhFatoGerador` | `emitidaEm` |
| `municipio` | `municipioFatoGerador` (leitor 2.0.0; é o `cMunFG`, não o município do endereço do emitente) |
| `uf` | a UF dos dois primeiros dígitos do código IBGE de `municipioFatoGerador`. O motor recusa município fora da UF (REG-018); na nota real é a mesma UF da chave. Ajuste da integração: a amostra sintética tem chave de MA e `cMunFG` de SP |
| `tpDoc` | 55 ou 65 |
| `itens[].numero`, `cst`, `cClassTrib` | do item |
| `itens[].ncm` | NCM do item (NF-e não manda NBS) |
| `itens[].baseCalculo` | **`declarado.vBC`**: o imposto é recalculado sobre a base declarada, e a base é conferida à parte |
| `itens[].quantidade`, `unidade` | quantidade e unidade do item; quantidade ausente vai como `"0"`, como na prova |
| `itens[].aliquotasNominais` | só quando o fato gerador é de 2027 em diante: ver "2027 em diante" |
| `baseNfe` | `anoFatoGerador` = ano de `emitidaEm`; `tipoDocumento` 55 ou 65; `natureza` `"bem"`; componentes `vProd`, `vFrete`, `vSeg`, `vOutro`, `vDesc`, `vICMS`, `vFCP`, `vPIS`, `vCOFINS` do item; `vIS` `"0"` |
| `validarXml` | `tipo` `nfe` ou `nfce`, `subtipo` `nota`, com o XML do Storage |

Item sem o grupo IBS/CBS (`declarado` nulo ou sem `vBC`) não vai ao motor e gera `grupo_ibscbs_ausente`.

**NFS-e nacional, prestador não optante (`opSimpNac` = `"1"`)**, na ordem da prova:

1. `validarXml` (`nfse`, `nota`).
2. Sem o grupo IBSCBS: `grupo_ibscbs_ausente` e para.
3. `opSimpNac` diferente de `"1"`: não apurado, `nfse_prestador_do_simples`, e para (o motor do Simples 1.0.2 só cobre `tpDoc` 55 e 65).
4. `validarIndicadorNfse` com `cIndOp`, `cClassTrib`, `nbs` e `data` = `nfse.dataCompetencia` (o `cTribNac` não vai, como na prova).
   - Válido: segue.
   - Inválido: `indicadoresNfse(nbs, data)`. Se o `cIndOp` não está na lista: `indicador_incompativel` (com os válidos). Se está: `classificacoesNfse(nbs, data)` e `classificacao_incompativel` (com as admitidas). Para.
   - Se a consulta de apoio falhar sem ser indisponibilidade: não apurado, `consulta_do_motor_falhou`.
5. `localDaOperacaoNfse(cIndOp, data)` devolve o código do local de incidência. O município esperado vem da nota:
   - 1: `municipioDestinatarioIbscbs`, ou `municipioTomador` quando não houver;
   - 2: `municipioTomador`;
   - 3: `municipioPrestador`;
   - 4: `municipioPrestacao`;
   - 5, 6 e 7 (evento, obra, trecho de via), ou município esperado que a nota não traz: não apurado, `local_de_incidencia_nao_lido`.
   - Diferente do `cLocalidadeIncid` declarado: `local_incidencia_diferente`.
6. `baseNfse` (`opSimpNac` 1, `situacao` conforme o leitor, `vServ`, `vDescIncond`, `vISSQN`, `vPIS`, `vCOFINS`, ano da competência). `baseRegimeGeral` nulo: não apurado, `base_nao_calculada`.
7. `calcularRegimeGeral` com um item: `nbs`, `cst`, `cClassTrib`, `baseCalculo` = base declarada, `quantidade` `"1"`, `unidade` `"UN"`, `tpDoc` 91, `dhFatoGerador` = `dataCompetencia` às 00:00 em -03:00, `municipio` = `cLocalidadeIncid` (ou `cLocIncid`), `uf` pelos dois primeiros dígitos do município.
8. Total: `vIBSTot` declarado contra estadual mais municipal.

**Simples Nacional, NF-e e NFC-e com `emitente.crt` 1 ou 2** (`calcularSimples`):

| Campo do motor | Vem de |
|---|---|
| `id`, `versao` | iguais ao regime regular |
| `data` | a data (`yyyy-MM-dd`) de `emitidaEm`, sem converter o fuso |
| `tpDoc` | `"55"` ou `"65"` |
| `CRT` | `emitente.crt` |
| `tpRegimeIBSCBS`, `tpEnteGov` | não vão |
| `itens[].cAtivSN` | `config_simples_cliente.c_ativ_sn`; ausente, o campo não vai |
| `itens[].cClassTrib`, `ncm` ou `nbs` | do item (só um dos dois, como o motor exige) |
| `itens[].baseCalculo` | `declarado.vBC`; se a nota não tem o grupo, `vProd + vFrete + vSeg + vOutro - vDesc`, somados em inteiros (a fórmula do contrato do motor) |
| `itens[].valorImpostoSeletivo` | `"0.00"` (item com imposto seletivo é "não apurado") |
| `itens[].pIBSSN`, `pCBSSN` | `aliquota_simples_cliente` da competência; ausentes, os campos não vão |

- `emitente.crt` 4 (MEI): não apurado, `mei_fora_do_escopo`, sem chamar o motor (ele recusa a operação inteira com VSN-019).
- `emitente.crt` 3 segue o regime regular.
- A **base não é conferida no Simples**: o motor do Simples não tem rota de base, e a fórmula acima é só para montar a entrada.
- **Sem alíquota informada:** o motor ainda valida atividade e classificação. Item com erro de classificação (campo `ncm`, `nbs`, `cst` ou `cClassTrib`, ou um destes códigos: VSN-021, VSN-022, VSN-023, VSN-047, VSN-048, VSN-049, VSN-050) gera `classificacao_incompativel`. Item que só recebeu VSN-004 ou VSN-006 (alíquota efetiva ausente) fica `parcial`: atividade e classificação conferidas, valores não, e a nota sai `nao_apurado` com `aliquota_simples_ausente`. Pelo código do motor, a alíquota só é exigida depois que atividade e classificação passaram, então esse erro sozinho prova que as duas estão certas.
- **Com alíquota informada:** o valor de IBS e o de CBS declarados (`vIBS`, `vCBS`) são comparados com `ibs.valor` e `cbs.valor` do motor, pela mesma regra do regime regular (o Simples tem um IBS só, sem divisão entre estado e município).
- "Conta" no Simples, sem alíquota, é o fechamento do total (`total_nao_fecha`), que é aritmética sobre a própria nota.

**O que não vai ao motor** (vira "não apurado", `tributacao_nao_coberta`, com a lista de grupos). Os grupos vêm de `itens[].gruposNaoConferidos` e de `compraGov` (leitor 2.0.0): imposto seletivo, diferimento, devolução de tributos, monofásico, tributação regular, crédito presumido, compra governamental e componente de base extra (`vII`, `vICMSUFDest`, `vFCPUFDest`, `vICMSMono`). A prova não cobriu nenhum deles; entram quando houver nota de teste e `VERSAO_REGRAS` nova. Na NFS-e, também ficam de fora locação (9903) e salão parceiro.

**2027 em diante.** Quando o fato gerador é de 01/01/2027 ou depois, o regime regular exige `aliquotasNominais` e responde `CALCULO_SIMULADO`.
- `aliquotasNominais` vem de `aliquota_referencia`: a linha vigente na data, procurando por município, depois UF, depois nacional.
- Sem linha vigente, usa-se a alíquota declarada na nota (como a prova). Nesse caso a alíquota não é verificada: não há pendência de alíquota, e a análise registra `conferencias.aliquota = "nao_verificada"`.
- Com linha vigente, alíquota declarada diferente vira `cbs_diferente`, `ibs_diferente` ou `ibs_esfera_errada` com severidade **revisar**, pelo menos enquanto a Receita não publicar as alíquotas oficiais.
- Toda análise de 2027 em diante, e todo item `CALCULO_SIMULADO`, grava `simulado = true`, e todo número derivado leva o rótulo "simulado".

### Comparação

Declarado × motor, sempre em inteiros (`BigInt`) na escala comum, sem passar por `number`. O que compara:

| O quê | Declarado (nota) | Motor | Resultado |
|---|---|---|---|
| Base (regime regular) | `declarado.vBC` | `base` de `baseNfe`, ou `baseRegimeGeral` de `baseNfse` | `base_diferente`, ou `desconto_fora_da_base` quando declarada menos esperada é igual ao desconto do item (maior que zero) |
| Alíquotas de IBS | `pIBSUF` e `pIBSMun` | `ibsUf.aliquota` e `ibsMun.aliquota` | `ibs_esfera_errada` quando estão trocadas, senão `ibs_diferente` (e não compara os valores do IBS) |
| Valores de IBS | `vIBSUF`, `vIBSMun`, `vIBS` | `ibsUf.valor`, `ibsMun.valor`, `ibs.valor` | `arredondamento_um_centavo` se a diferença é de um centavo, senão `ibs_diferente` (só o primeiro campo que difere) |
| CBS | `pCBS`, `vCBS` | `cbs.aliquota`, `cbs.valor` | `arredondamento_um_centavo` se a alíquota é igual e a diferença é de um centavo, senão `cbs_diferente` |
| Totais (NF-e e NFC-e) | `totais.vBC`, `vCBS`, `vIBS` | soma dos itens declarados com grupo | `total_nao_fecha`, uma pendência por campo |
| Total de IBS (NFS-e) | `vIBSTot` | estadual mais municipal declarados | `total_nao_fecha` (campo `vIBS`) |
| Nota sem `IBSCBSTot` | — | — | `grupo_ibscbs_ausente` (item 0, campo `IBSCBSTot`) |

Alíquota compara a **nominal** (`aliquota`), como a prova, e não a efetiva depois da redução.

Item cujo estado no motor não é `CALCULADO` nem `CALCULO_SIMULADO`:
- erro de campo `ncm`, `nbs`, `cst` ou `cClassTrib` (o ponteiro do motor): `classificacao_incompativel`, com o código do motor;
- `NAO_CALCULADO` do Simples com `motivoEstado`: não apurado, `simples_nao_calculado`, com o código (por exemplo `CATIVSN_AUSENTE`);
- qualquer outro código ou estado (`NAO_IMPLEMENTADO`, `INCONSISTENCIA_ENTRADA`, `FALHA_TECNICA`): não apurado, `erro_do_motor`, com o código. Nenhum erro do motor é descartado em silêncio.

**Tolerância: zero, e por quê.**
1. O motor devolve valores já arredondados pela regra oficial. Qualquer diferença vem do emitente.
2. A rejeição 1091 mostra que a SEFAZ confere o total contra a soma dos itens. Não existe margem oficial que o Conforma possa assumir.
3. A versão 1.7.2 do motor mudou o arredondamento em centavos. Por isso a diferença de um centavo tem código próprio, severidade "revisar" e pode ser ignorada de uma vez pela causa. Assim o contador decide, e o produto não esconde.
4. A constante é uma só (`LIMITE_DO_CENTAVO = 1n`, em centavos) e mudá-la é mudar `VERSAO_REGRAS`.

Regras que evitam pendência dobrada ou falsa:
- Se o item não tem grupo, nada mais é comparado nele.
- `grupo_ibscbs_ausente` é uma pendência por nota (item 0), com a lista dos itens (até 50 números) em `dados`.
- Teto de 200 pendências por nota. O que passar não é gravado em silêncio: `conferencias.pendenciasTruncadas` guarda quantas ficaram de fora, e a tela mostra o aviso.
- Cada pendência guarda `declarado` e `motor` como `Decimal` e o `impacto` em centavos: a diferença absoluta, quando a pendência é de valor. Pendência de classificação, leiaute, indicador e local fica sem impacto ("não mensurado"). A soma do impacto das abertas é o "valor em jogo".

### Catálogo de pendências

Cada código é estável: nunca é renomeado nem reaproveitado. Trocar texto, severidade ou regra muda `VERSAO_REGRAS` (hoje `"1.0.0"`). **Títulos e orientações não têm algarismo**, e há teste para isso, porque a guarda de saída da 017 recusa qualquer número. As severidades abaixo são proposta (decisão 1).

Regra da severidade: o que o próprio motor recusa como validação (erro de item, `valido: false`, leiaute) é **bloqueia**; o que é diferença de valor achada pela comparação é **corrigir**; diferença de um centavo é **revisar**.

| Código | Título | Severidade | O que está errado | Impacto | Orientação |
|---|---|---|---|---|---|
| `xml_fora_do_leiaute` | XML fora do leiaute | bloqueia | O arquivo não segue o leiaute oficial. Mostra a posição que o motor apontou. | A nota fora do leiaute é recusada na autorização; se já foi autorizada, o XML que chegou está diferente do original. | Peça o XML original, direto do emissor, e envie de novo. Se veio de um ERP, confira se o sistema mexeu no arquivo depois da emissão. |
| `grupo_ibscbs_ausente` | Grupo IBS/CBS ausente | corrigir | O item (ou o total da nota) não traz o grupo do IBS e da CBS. | O imposto da operação não aparece na nota e pode ser cobrado depois. | Confira no ERP se o item tem a classificação do IBS e da CBS cadastrada e emita a nota de novo com o grupo preenchido. |
| `classificacao_incompativel` | Classificação incompatível ou ausente | bloqueia | A classificação (CST e cClassTrib) não é aceita para o NCM ou o NBS do item. Mostra a combinação e, na NFS-e, as admitidas. | O motor recusa a combinação e a nota pode ser rejeitada. | Corrija o cadastro do produto ou do serviço com uma classificação admitida e emita de novo. |
| `indicador_incompativel` | Indicador de operação incompatível com o serviço | bloqueia | O indicador de operação não serve para o NBS do serviço. Mostra os válidos. | O local de incidência e o imposto podem sair errados. | Troque o indicador de operação no cadastro do serviço; se o serviço mudou de natureza, confira o NBS. |
| `local_incidencia_diferente` | Local de incidência do IBS diferente | corrigir | O IBS foi declarado para um município, mas o indicador de operação manda usar outro. | O IBS vai para o município errado. | Confira o endereço do tomador (ou o local da prestação) e o indicador de operação, e emita de novo com o município certo. |
| `base_diferente` | Base de cálculo diferente | corrigir | A base declarada é diferente da calculada pelo motor. | Todo o IBS e a CBS do item saem sobre a base errada. | Confira no ERP o que entra na base (frete, seguro, outras despesas, desconto, ICMS, PIS e COFINS) e corrija a regra de montagem. |
| `desconto_fora_da_base` | Desconto fora da base | corrigir | O desconto do item não foi abatido da base. | IBS e CBS calculados sobre um valor maior que o devido. | Peça ao cliente para configurar o ERP a abater o desconto da base do IBS e da CBS. |
| `ibs_esfera_errada` | IBS na esfera errada (estado × município) | corrigir | As alíquotas do estado e do município estão trocadas em relação ao motor. | O IBS é repartido entre estado e município de forma invertida. | Confira o município de incidência e a UF do estabelecimento no cadastro; o ERP está invertendo as parcelas. |
| `ibs_diferente` | IBS diferente | corrigir | A alíquota ou o valor do IBS é diferente do calculado. | IBS a menos ou a mais na nota. | Confira a alíquota e a classificação do item no cadastro do ERP e corrija a regra de cálculo. |
| `cbs_diferente` | CBS diferente | corrigir | A alíquota ou o valor da CBS é diferente do calculado. | CBS a menos ou a mais na nota. | Confira a alíquota e a classificação do item no cadastro do ERP e corrija a regra de cálculo. |
| `arredondamento_um_centavo` | Arredondamento de um centavo | revisar | O valor difere em um centavo do calculado. | Pequeno, mas pode aparecer como diferença de total. | Veja se o ERP arredonda por item ou pelo total. Se o cliente só tem diferenças de um centavo, a decisão é do escritório: ignore a causa com o motivo "risco aceito". |
| `total_nao_fecha` | Total não fecha | corrigir | O total declarado (base, CBS ou IBS) difere da soma dos itens. Para a CBS: "Total de CBS difere da soma dos itens". | Esta diferença pode causar rejeição de total. | O ERP soma o total de um jeito diferente da soma dos itens; confira o arredondamento e peça a correção. |

**Chave da causa** por código (sempre códigos e percentuais; nunca reais, nome ou texto livre; só caracteres `A-Z a-z 0-9 / . , _ : > -`; no máximo 200):

| Código | Chave |
|---|---|
| `xml_fora_do_leiaute` | modelo |
| `grupo_ibscbs_ausente` | modelo / NCM ou NBS do primeiro item afetado |
| `classificacao_incompativel` | CST / cClassTrib / NCM ou NBS |
| `indicador_incompativel` | cIndOp / NBS |
| `local_incidencia_diferente` | cIndOp / quem foi declarado (`prestador`, `tomador`, `prestacao` ou `outro`) |
| `base_diferente` | modelo / componentes com valor no item (`vDesc`, `vFrete`...), em ordem alfabética |
| `desconto_fora_da_base` | modelo |
| `ibs_esfera_errada`, `ibs_diferente` | alíquotas declaradas > alíquotas do motor (e o cClassTrib, no `ibs_diferente`) |
| `cbs_diferente` | alíquota declarada > alíquota do motor / cClassTrib |
| `arredondamento_um_centavo`, `total_nao_fecha` | campo / modelo |

A causa é única por cliente, código, chave e `simulado`.

### Resultado da nota e "não apurado"

- `com_pendencia`: há pelo menos uma pendência.
- `nao_apurado`: não há pendência, mas alguma parte ficou sem conferir (um item, ou um passo da nota).
- `conforme`: nenhuma pendência e nada sem conferir.
- Nota com pendência **e** parte não apurada fica `com_pendencia`, e a parte não apurada aparece na lista.
- `fora_da_reforma`: o motor respondeu REG-028 em qualquer chamada.
- Nota de homologação (`ambiente = homologacao`): não apurada, `nota_de_homologacao`, sem chamar o motor (decisão 11).

Cada item da análise tem uma situação: `conferido`, `parcial`, `nao_apurado` ou `sem_grupo`.

| Motivo | Quando | O que o contador faz |
|---|---|---|
| `leitor_desatualizado` | `versaoLeitor` anterior à 2.0.0 | Reenviar o XML (a nota é lida de novo) |
| `nota_de_homologacao` | ambiente de homologação | Nada: é nota de teste |
| `tributacao_nao_coberta` | grupo da lista "o que não vai" | Conferir à mão; a lista de grupos aparece |
| `nfse_prestador_do_simples` | NFS-e com `opSimpNac` diferente de 1 | Conferir à mão: o motor do Simples só cobre NF-e e NFC-e |
| `mei_fora_do_escopo` | CRT 4 | Conferir à mão |
| `regime_ausente` | sem `crt` ou sem `opSimpNac` | Conferir à mão |
| `simples_nao_calculado` | item `NAO_CALCULADO` do Simples (`CATIVSN_AUSENTE`, `CATIVSN_DESCONHECIDO`, `CATIVSN_INADMISSIVEL_NO_DOCUMENTO`, `REGIME_SOMENTE_RECEITA`, `ANEXO_SEM_ALIQUOTA_CBS` e os que vierem) | Informar a atividade do cliente (`cAtivSN`) quando for o caso |
| `aliquota_simples_ausente` | item do Simples que só recebeu VSN-004 ou VSN-006 | Informar a alíquota efetiva da competência |
| `local_de_incidencia_nao_lido` | local 5, 6 ou 7, ou município que a nota não traz | Conferir à mão |
| `base_nao_calculada` | `baseNfse` devolveu base nula | Conferir à mão |
| `dado_ausente_na_nota` | NBS ou município de incidência ausentes na NFS-e | Conferir à mão |
| `consulta_do_motor_falhou` | consulta de apoio da NFS-e falhou sem ser indisponibilidade | Reanalisar depois |
| `erro_do_motor` | código ou estado do motor que o catálogo ainda não mapeia | Conferir à mão; o Conforma alerta o Alberto |
| `contrato_do_motor` | resposta do motor fora do contrato (`CONTRATO`) | Reanalisar depois; alerta |
| `entrada_recusada_pelo_motor` | o motor respondeu 400 (`ENTRADA_INVALIDA`): é defeito do Conforma | Reanalisar depois; alerta |

### Casos de borda

| Caso | O que acontece |
|---|---|
| Nota emitida antes de 2026 | A 003 a guarda como `fora_da_reforma` e não a enfileira. Se chegar à análise (ou o motor responder REG-028), o resultado é `fora_da_reforma`. Nunca é pendência e fica fora de todas as métricas |
| Nota cancelada antes da análise | A 003 não a enfileira. Não há análise |
| Nota cancelada depois da análise | Um gatilho no banco (`situacao` de `nota` vira `cancelada`) passa as pendências abertas para `obsoleta` e atualiza as contagens. A nota sai das métricas |
| NFS-e de prestador do Simples | Depois do leiaute e do grupo, vai para `nao_apurado` (`nfse_prestador_do_simples`) |
| Simples sem PGDAS-D (sem alíquota informada) | Confere atividade, classificação e a soma do total. Valores de IBS e CBS ficam "não apurado" |
| Simples sem atividade (`cAtivSN`) | O motor devolve `NAO_CALCULADO` sem erro. A nota fica `nao_apurado` (`simples_nao_calculado`). A classificação ainda é conferida |
| 2027 em diante | Tabela de referência com a declarada como reserva, `simulado = true` e severidade máxima "revisar" nas pendências de alíquota |
| Cliente pausado ou arquivado (008) | Não analisa. A análise espera e a varredura a faz quando o cliente voltar a `ativo` |
| Conta suspensa ou cancelada | Não analisa. A varredura retoma quando a conta voltar |
| XML já apagado pela retenção | A reanálise não repete o leiaute: herda o resultado da análise anterior e marca `conferencias.leiaute = "herdado"`; sem análise anterior, `"nao_conferido"` |
| Mensagem repetida | A chave única da análise faz a segunda ser ignorada |
| Reemissão com chave nova | É outra nota. A pendência da antiga continua até o contador baixar |

### Causas, estados e quem pode o quê

Estados da pendência (`aberta`, `corrigida`, `ignorada`, `obsoleta`) e o que muda cada um:

| De → para | Quem | Efeito |
|---|---|---|
| `aberta` → `corrigida` | dono e analista, uma pendência ou uma causa inteira | Sai das abertas e entra nas corrigidas |
| `aberta` → `ignorada` | dono e analista, com o motivo: `nao_se_aplica`, `risco_aceito`, `erro_do_conforma` ou `outro` | Sai das abertas e entra nas ignoradas. Sem texto livre, para não entrar nome de pessoa |
| `corrigida` ou `ignorada` → `aberta` | dono e analista ("reabrir") | Volta para as abertas |
| `aberta` → `obsoleta` | o sistema: a reanálise não achou mais, ou a nota foi cancelada | Sai das abertas e das métricas |
| `obsoleta` → `aberta` | o sistema: a reanálise achou de novo | Volta para as abertas |
| qualquer estado, leitura | ninguém com papel `leitura` | Só vê |

- A reanálise nunca desfaz uma baixa: pendência `corrigida` ou `ignorada` que a nova análise ainda encontra continua como está.
- Só marca `obsoleta` o código que a reanálise realmente conferiu (a lista `conferidos` do resultado). Reanálise sem XML não toca em `xml_fora_do_leiaute`.
- **Causa baixada e nota atrasada.** A causa guarda `baixada_em`. Pendência nova numa causa baixada nasce já baixada, com o mesmo estado, se a nota foi emitida até aquela data. Se foi emitida depois, a causa **reabre** e a pendência nasce aberta (decisão 7).
- Toda mudança de estado vai para `evento_auditoria` (`pendencia.corrigida`, `pendencia.ignorada`, `pendencia.reaberta`, `causa.corrigida`, `causa.ignorada`, `causa.reaberta`), com código, motivo e quantidade. Nunca com nome nem valor.
- Conta suspensa ou cancelada bloqueia todas essas ações (`exigeContaAtiva`).
- **Discordância medida.** Ignorar com `erro_do_conforma` é a forma de o contador dizer "o Conforma errou". O resumo expõe `avaliacao`, e é daí que sai a taxa do critério do piloto.

### Nota faltando

Não é pendência de nota. É um aviso por cliente, em `nota_faltando`, que sai sozinho quando o fato se resolve.

1. **Buraco na numeração** (`tipo = numeracao`), só NF-e e NFC-e.
   - Por cliente, modelo e série, ordenam-se os números das notas emitidas por ele (situação `lida`, `cancelada` ou `fora_da_reforma`; nunca `recebida`).
   - Entre dois números conhecidos e seguidos, os que faltam formam um intervalo (`numero_de` a `numero_ate`). Nunca se extrapola antes do primeiro nem depois do último.
   - Exemplo: 18.200 e 18.202 geram "falta a 18.201". Se a 18.201 chegar, o aviso vira `chegou`.
   - Intervalo acima de 500 números vira um único aviso `aberta` sem lista de números (provável troca de série).
   - Cada análise concluída marca a chave (cliente, modelo, série) em `privado.numeracao_pendente`, e a rotina `conferir_numeracao` recalcula só as marcadas, a cada 10 minutos.
   - Reconciliação: intervalo igual ao antigo mantém o aviso; intervalo novo contido num antigo `ignorada` herda o estado; antigo `aberta` que não existe mais vira `chegou`.
   - Só `ignorada` com motivo (`inutilizada`, `nao_emitida`, `outro`) por dono ou analista.
2. **Cliente sem nota no mês** (`tipo = cliente_sem_nota`).
   - A rotina diária `conferir_cliente_sem_nota` avalia a competência anterior a partir do dia 6 de cada mês.
   - Cliente `ativo` com nota emitida em algum dos três meses antes e nenhuma na competência gera o aviso.
   - Vira `chegou` quando entra nota daquela competência, ou quando o cliente deixa de ser `ativo`.
   - A 003 já pede notas por e-mail nos clientes que não mandaram o mês anterior; as duas regras são independentes e a unificação fica para depois.
3. NFS-e fica fora da numeração (decisão 9): a numeração `nNFSe` vem do ambiente emissor e a contiguidade por prestador não está confirmada.

### Execução

1. **Quem enfileira:** a função `gravar_nota` da 003, que já envia `{ notaId, escritorioId, idRequisicao }` à fila `analises` para nota `lida`. A 004 aceita também um campo opcional `motivo: "reanalise"` (acréscimo compatível).
2. **Consumidor** (`apps/worker/src/analise/`): `processarUmaVez` da fila trata uma mensagem por vez, então o módulo registra **8 consumidores iguais da mesma fila** (`ANALISE_CONCORRENCIA`, padrão 8, igual a `MOTOR_CONCORRENCIA`), cada um com `quantidade` 2 e visibilidade de 120 s. Não se mexe em `fila.ts`.
3. **Passos por mensagem:**
   1. lê o contexto pela função `contexto_da_analise` (nota, situação do cliente e da conta, `cAtivSN` e alíquotas do Simples, linhas da tabela de 2027). Nota que não é `lida` é ignorada;
   2. cliente diferente de `ativo`, ou conta sem `podeEscrever`: não grava nada e confirma a mensagem (a varredura cuida);
   3. `versaoLeitor` anterior à 2.0.0: grava `nao_apurado` (`leitor_desatualizado`);
   4. calcula o `entrada_hash`, lê a versão dos motores (`versao()`, com cache) e, se a análise com essa chave já existe, confirma e termina;
   5. lê o XML do Storage só se a nota é NF-e, NFC-e ou NFS-e com `xml_apagado_em` nulo;
   6. chama `analisarNota` (domínio) com o adaptador;
   7. grava tudo numa transação, pela função `gravar_analise`.
4. **Falhas:**
   - `INDISPONIVEL` em qualquer chamada: nada é gravado, a mensagem volta com espera de 30, 60, 120, 240 e 480 s (`ErroTemporario`). Depois de 5 tentativas vai para o arquivo da fila e a varredura a reenfileira.
   - `CONTRATO` ou `ENTRADA_INVALIDA`: grava `nao_apurado` e registra alerta (`analise_alerta`, sem conteúdo).
   - `NEGOCIO` de operação inteira (por exemplo REG-028 ou VSN-019): vira `fora_da_reforma` ou `mei_fora_do_escopo`; qualquer outro código vira `erro_do_motor`.
   - Respostas com versões diferentes na mesma nota: refaz a nota uma vez; se repetir, `ErroTemporario`.
5. **Idempotência:** a análise é única por `(nota_id, versao_regras, versao_motor_chave, entrada_hash)`. A chave da versão é, por exemplo, `rr=1.7.2/V0073/2026-11-09;sn=-`. O `entrada_hash` é o SHA-256 do JSON canônico do que vai ao motor, mais a versão do leitor. Entrega repetida não duplica; entrada nova (alíquota do Simples mudou) gera análise nova ao lado.
6. **Varredura:** a rotina `varrer_analises` (pg_cron, a cada 5 minutos, pela fila `rotinas`) acha notas `lida` sem `analise_atual`, com mais de 2 minutos, de cliente `ativo` e conta com acesso, e reenfileira até 2.000 por vez. Duplicada é inofensiva (item 5). O resumo mostra `semAnalise`.
7. **Reanálise e versão:** `POST /api/v1/analise/reanalisar` (nota, ou cliente com competência opcional, até 5.000 notas) enfileira com `motivo: "reanalise"`. A troca de versão do motor **não** dispara reanálise sozinha (018). O domínio exporta `analiseDesatualizada(atual, versoes)`, que a 018 usa.
8. **Carga:** 5.000 NF-e de 5 itens, com o motor real, em até 90 s no CI. A prova mediu de 112 a 140 notas por segundo, ou seja, de 36 a 45 s; o critério dá folga de duas vezes. O worker chama `aquecer()` ao subir.
9. **Cron:** `varrer-analises`, `conferir-numeracao` e `conferir-cliente-sem-nota` nascem desligadas, como as da 001 e da 003, e o deploy validado liga.

### Métricas (definição única)

As contagens só olham notas com `nota.situacao = 'lida'` e resultado atual diferente de `fora_da_reforma`.

| Métrica | Definição |
|---|---|
| `notasConferidas` | notas com `primeira_conclusiva` preenchida. É `conformes + comProblema` |
| `conformes` | notas cuja **primeira análise conclusiva** foi `conforme` |
| `comProblema` | notas cuja primeira análise conclusiva foi `com_pendencia` |
| **conformidade** | `conformes ÷ notasConferidas` (`conformidadeBp`, em pontos-base). Fixa: corrigir depois não a melhora |
| `abertas` | notas com pelo menos uma pendência `aberta` |
| `corrigidas` | notas com problema que não têm pendência aberta nem ignorada e têm alguma corrigida ou obsoleta |
| `ignoradas` | notas com problema, sem aberta nem corrigida e com alguma ignorada |
| `naoApuradas`, `simuladas`, `foraDaReforma`, `semAnalise` | contagens à parte, nunca somadas à conformidade |
| `valorEmJogo` | soma do `impacto` das pendências abertas **não simuladas**; o valor simulado de 2027 fica só em `valorEmJogo2027` |
| `valorConferido` | CBS e IBS destacados nas notas conferidas da competência |
| `valorEmJogo2027` | ver decisão 8 |
| `avaliacao` | pendências corrigidas, ignoradas por discordância (`erro_do_conforma`) e abertas |

- "Pendências abertas = notas com problema menos as já corrigidas" (000) vale quando nada é reanalisado. A definição que a API usa é a direta (notas com pendência aberta) porque uma reanálise pode achar problema numa nota que estava conforme. A **ignorada** sai das abertas e é mostrada à parte (decisão 3).
- `bloqueiam` e `porSeveridade` contam notas distintas, `apontadas` (aberta, corrigida ou ignorada) e `abertas`.
- `abertas`, `corrigidas` e `ignoradas` não somam `comProblema` (uma nota pode ter pendência aberta sem ter sido problema na primeira análise), e ninguém deve somar essas contagens.
- `competencia` em `/causas` filtra pela competência da nota.
- O placar do PDF (007) usa a mesma função, por cliente e competência.

### Segurança da parte

| Parte | Por onde | Proteções |
|---|---|---|
| Telas | `api/v1`: `causas`, `pendencias`, `notas`, `analise`, `clientes/{id}/placar` e `clientes/{id}/simples` | Toda rota por `definirRota`, com papel, limite, Zod `strictObject` e `exigeContaAtiva` (padrão em método que altera). Tabela de rotas logo abaixo |
| Worker | fila `analises`, mensagem validada por Zod estrito | `service_role` só no worker; timeout e repetição do adaptador; tempo máximo por mensagem de 120 s; erro de uma nota não derruba as outras; log só com id, código, contagem e duração |
| Motores | só pelo adaptador, rede privada | Nada novo: a guarda de CI da 002 (só `packages/motor-receita` lê as URLs) vale |
| Banco | RLS fechada por padrão; escrita só por função | `revoke` do que não é da pessoa; `GRANT` por coluna; funções em `privado` com wrapper `public` `security definer`, `set search_path = ''` e comentário `rpc:` |
| Storage `xml` | worker lê com `service_role`; a pessoa baixa pela URL assinada da 003 | A 004 não abre caminho novo |

| Rota | Papéis | Limite | Conta |
|---|---|---|---|
| `GET` de leitura (todas) | dono, analista, leitura | `leitura` | — |
| `POST /causas/{id}/corrigir`, `/ignorar`, `/reabrir` | dono, analista | `escrita` | ativa |
| `POST /pendencias/{id}/corrigir`, `/ignorar`, `/reabrir` | dono, analista | `escrita` | ativa |
| `POST /analise/faltando/{id}/ignorar` | dono, analista | `escrita` | ativa |
| `PUT /clientes/{id}/simples` | dono, analista | `escrita` | ativa |
| `POST /analise/reanalisar` | dono, analista | `escrita` e `reanalise` | ativa |
| `POST /notas/buscar` (chave de acesso no corpo) | dono, analista, leitura | `busca_de_nota` | — |

Regras novas em `apps/web/server/limites.ts`:

```ts
// 004 · Análise de notas
reanalise: { chave: "escritorio", maximo: 6, janelaSegundos: HORA },
busca_de_nota: { chave: "pessoa", maximo: 60, janelaSegundos: MINUTO },
```

A chave de acesso inteira nunca vai em query string: a busca por chave é `POST` com a chave no corpo, para ela não cair em log de proxy. O log do `definirRota` guarda só o caminho.

### Critérios de aceite

1. **Gabarito da prova:** as 21 notas sintéticas passam pelo adaptador e pelo domínio e cada uma sai com exatamente a causa do `manifesto.json` (10 NF-e, 11 NFS-e), contra os motores de verdade.
2. **Rejeição 1091:** nota com itens de R$ 2.315,79 e R$ 690,52 e o total de CBS que não fecha gera `total_nao_fecha` no campo `vCBS` ("Total de CBS difere da soma dos itens").
3. **Versão e idempotência:** a mesma mensagem duas vezes gera uma análise. Uma versão nova do motor (simulada) gera uma segunda análise, e a primeira continua igual (critério 3 da 000). Toda análise grava `versao_motor` (`versaoApp`, `versaoDb`, `dataVersaoDb`) e `versao_regras`.
4. **Causa:** a mesma causa em 6 notas do cliente vira 1 causa com 6 notas; "corrigir" baixa as 6; "reabrir" devolve as 6 (critério 8 da 000).
5. **Estados e papéis:** dono e analista corrigem, ignoram (com motivo da lista) e reabrem; `leitura` recebe 403; conta suspensa recebe 422 `CONTA_SUSPENSA`; cada mudança deixa uma linha em `evento_auditoria`.
6. **Nota faltando:** a sequência 18.200 e 18.202 gera o aviso da 18.201; a chegada da 18.201 o fecha; um intervalo `ignorada` que encolhe continua ignorado.
7. **Cancelada:** cancelamento depois da análise deixa as pendências `obsoleta` e tira a nota das métricas; nota cancelada antes não é analisada.
8. **Fora da reforma:** nota de 2025 e REG-028 numa nota de 2026 saem `fora_da_reforma`, fora das métricas.
9. **NFS-e do Simples (nota 509 da prova):** `nao_apurado` com `nfse_prestador_do_simples`; nunca conforme, nunca pendência.
10. **Simples:** com atividade e alíquota, compara IBS e CBS; sem alíquota, confere atividade e classificação e a nota sai `nao_apurado` (`aliquota_simples_ausente`); sem atividade, `simples_nao_calculado`; CRT 4, `mei_fora_do_escopo` sem chamar o motor.
11. **2027:** as notas 18309 e 510 da prova saem `conforme` e `simulado`; com linha na tabela e alíquota declarada errada, a pendência é `revisar` e `simulado`; sem linha, `conferencias.aliquota = "nao_verificada"`.
12. **Motor fora do ar:** nenhuma análise é gravada, a mensagem volta, e quando o motor volta a nota é analisada. Com a mensagem arquivada, a varredura a reenfileira. O resumo mostra `semAnalise` enquanto isso.
13. **Carga:** 5.000 NF-e de 5 itens analisadas em até 90 s no CI, com o motor real e 8 laços.
14. **Maior caso:** uma NF-e de 990 itens é analisada sem estourar a visibilidade de 120 s e respeita o teto de 200 pendências (com `pendenciasTruncadas`).
15. **Isolamento:** RLS em todas as tabelas novas; a pessoa do escritório A não vê análise, causa, pendência, aviso nem configuração do Simples do B.
16. **LGPD:** a sonda (CPF, nome e descrição fictícios na nota e no XML) não aparece em `analise`, `pendencia`, `causa`, `nota_faltando`, no log do worker nem no log das rotas. `dados` com campo fora da lista é recusado.
17. **Catálogo:** todo código tem título, severidade, texto de erro, impacto, orientação e chave de causa; nenhum título nem orientação tem algarismo.
18. **Métricas:** `conformes + comProblema = notasConferidas`; corrigir não muda a conformidade; ignorada sai das abertas; `avaliacao` conta `erro_do_conforma`.
19. **Contrato:** `contrato.test.ts` percorre toda rota nova e confere `definirRota`, papel, limite e Zod estrito.
20. **Não apurado nunca é conforme:** teste que passa por todos os motivos e confere que nenhum vira `conforme` nem entra na conformidade.

### Contratos congelados

**Leitor 2.0.0** (`@conforma/dominio/nota`, ponto de contato com a 003). `VERSAO_LEITOR` passa de `"1.0.0"` para `"2.0.0"`. Só entram campos; nenhum muda de sentido. Os caminhos no XML saem da exploração, com as amostras oficiais.

```ts
type GrupoNaoConferido =
  | "imposto_seletivo" | "diferimento" | "devolucao_tributos" | "monofasico"
  | "tributacao_regular" | "credito_presumido" | "componente_de_base_extra";

// NotaLida ganha:
emitente: { /* ... */ crt: "1" | "2" | "3" | "4" | null };       // NF-e e NFC-e; NFS-e: null
municipioFatoGerador: string | null;                              // cMunFG; NFS-e: null
compraGov: { tpEnteGov: string; tpOper: string | null } | null;
// ItemLido ganha:
gruposNaoConferidos: GrupoNaoConferido[];
// DadosNfse ganha:
dataCompetencia: string;                                          // dCompet, yyyy-MM-dd
cLocIncid: string | null;
municipioDestinatarioIbscbs: string | null;                       // IBSCBS/dest/end/endNac/cMun
situacao: "comum" | "locacao_9903" | "salao_parceiro";
```

**Domínio** (`packages/dominio/src/analise/tipos.ts`, puro; a única dependência de fora é a porta `MotorCalculo`)

```ts
import type { Decimal, MotorCalculo, VersaoMotor } from "@conforma/dominio/motor";
import type { NotaLida } from "@conforma/dominio/nota";

export const VERSAO_REGRAS = "1.0.0";
export const LIMITE_DO_CENTAVO = 1n;               // em centavos
export const TETO_DE_PENDENCIAS_POR_NOTA = 200;

export type CodigoDePendencia =
  | "xml_fora_do_leiaute" | "grupo_ibscbs_ausente" | "classificacao_incompativel"
  | "indicador_incompativel" | "local_incidencia_diferente" | "base_diferente"
  | "desconto_fora_da_base" | "ibs_esfera_errada" | "ibs_diferente" | "cbs_diferente"
  | "arredondamento_um_centavo" | "total_nao_fecha";
export type Severidade = "bloqueia" | "corrigir" | "revisar";
export type SituacaoDaPendencia = "aberta" | "corrigida" | "ignorada" | "obsoleta";
export type MotivoParaIgnorar = "nao_se_aplica" | "risco_aceito" | "erro_do_conforma" | "outro";
export type ResultadoDaAnalise = "conforme" | "com_pendencia" | "nao_apurado" | "fora_da_reforma";
export type MotivoNaoApurado =
  | "leitor_desatualizado" | "nota_de_homologacao" | "tributacao_nao_coberta"
  | "nfse_prestador_do_simples" | "mei_fora_do_escopo" | "regime_ausente"
  | "simples_nao_calculado" | "aliquota_simples_ausente" | "local_de_incidencia_nao_lido"
  | "base_nao_calculada" | "dado_ausente_na_nota" | "consulta_do_motor_falhou"
  | "erro_do_motor" | "contrato_do_motor" | "entrada_recusada_pelo_motor";

/** Só isto pode ser gravado em `pendencia.dados`. Nunca nome, descrição, CPF ou trecho de XML. */
export type DadosDaPendencia = {
  codigoDoMotor?: string;               // REG-011, VSN-047...
  mensagemDoLeiaute?: string;           // só em xml_fora_do_leiaute, já saneada pelo adaptador
  ncm?: string; nbs?: string; cst?: string; cClassTrib?: string; cIndOp?: string;
  admitidas?: string[];                 // classificações ou indicadores válidos (até 30)
  aliquotaDeclarada?: Decimal; aliquotaMotor?: Decimal;
  aliquotaUfDeclarada?: Decimal; aliquotaMunDeclarada?: Decimal;
  aliquotaUfMotor?: Decimal; aliquotaMunMotor?: Decimal;
  municipioDeclarado?: string; municipioEsperado?: string; localDoMotor?: string;
  campoDoTotal?: "vBC" | "vCBS" | "vIBS" | "IBSCBSTot";
  descontoDoItem?: Decimal;
  componentes?: string[];
  itensAfetados?: number[];             // até 50
};

export type PendenciaNova = {
  codigo: CodigoDePendencia;
  severidade: Severidade;
  item: number;                         // 0 = a nota inteira
  campo: string;                        // "" quando não há
  declarado: Decimal | null;
  motor: Decimal | null;
  unidade: "reais" | "percentual" | null;
  impactoCentavos: bigint | null;
  dados: DadosDaPendencia;
  chaveDaCausa: string;
};
export type NaoApurado = {
  item: number | null;
  motivo: MotivoNaoApurado;
  codigoDoMotor: string | null;
  grupos?: string[];
};
export type ItemComparado = {
  n: number;
  situacao: "conferido" | "parcial" | "nao_apurado" | "sem_grupo";
  estadoNoMotor: string | null;
  codigosDoMotor: string[];
  baseDoMotor: Decimal | null;
  declarado: ValoresDoItem | null;
  motor: ValoresDoItem | null;
  memoriaDeCalculo: unknown | null;     // fatia do bruto do motor; só para item com pendência ou não apurado
};
export type ValoresDoItem = {
  baseCalculo: Decimal | null;
  ibsUf: { aliquota: Decimal | null; valor: Decimal | null } | null;
  ibsMun: { aliquota: Decimal | null; valor: Decimal | null } | null;
  ibs: { aliquota: Decimal | null; valor: Decimal | null } | null;
  cbs: { aliquota: Decimal | null; valor: Decimal | null } | null;
};
export type Conferencias = {
  leiaute: "ok" | "invalido" | "herdado" | "nao_conferido";
  aliquota: "motor" | "referencia" | "nao_verificada";
  pendenciasTruncadas: number;
};

export type AliquotaDeReferencia = {
  vigenciaInicio: string; vigenciaFim: string | null;
  uf: string | null; municipioIbge: string | null;
  cbs: Decimal; ibsEstadual: Decimal; ibsMunicipal: Decimal;
};
export type EntradaDaAnalise = {
  notaId: string;
  nota: NotaLida;
  simples: { cAtivSN: string | null; aliquotas: { pIBS: Decimal; pCBS: Decimal } | null };
  referencia: AliquotaDeReferencia | null;      // linha vigente no fato gerador (2027 em diante)
  referencia2027: AliquotaDeReferencia | null;  // para a projeção do valor em jogo
};
export type PortasDaAnalise = {
  motor: MotorCalculo;
  xml(): Promise<string | null>;                // null = XML já apagado
};
export type VersoesDoMotor = { regimeRegular: VersaoMotor | null; simplesNacional: VersaoMotor | null };
export type AnaliseFeita = {
  resultado: ResultadoDaAnalise;
  simulado: boolean;
  versaoMotor: VersoesDoMotor;
  conferencias: Conferencias;
  itens: ItemComparado[];
  pendencias: PendenciaNova[];
  naoApurado: NaoApurado[];
  conferidos: CodigoDePendencia[];              // o que esta análise realmente verificou
};
export type AnaliseAdiada = { adiada: true; motivo: "motor_indisponivel" | "versao_mudou" };

// Funções puras (sem relógio, sem env, sem banco):
export function entradaHash(e: EntradaDaAnalise): string;                    // SHA-256 hex do que vai ao motor
export function analisarNota(e: EntradaDaAnalise, p: PortasDaAnalise): Promise<AnaliseFeita | AnaliseAdiada>;
export function descrever(p: { codigo: CodigoDePendencia; declarado: Decimal | null; motor: Decimal | null;
                               unidade: "reais" | "percentual" | null; dados: DadosDaPendencia }):
  { titulo: string; oQueEstaErrado: string; impacto: string; orientacao: string };   // valores em pt-BR
export const CATALOGO: Record<CodigoDePendencia, { titulo: string; severidade: Severidade; impacto: string;
                                                   orientacao: string; campos: string[] }>;
export function analiseDesatualizada(a: { versaoRegras: string; versaoMotor: VersoesDoMotor },
                                     atual: { versaoRegras: string; versaoMotor: VersoesDoMotor }): boolean;
export function buracosDeNumeracao(numeros: bigint[]): { de: bigint; ate: bigint }[];
export function projetar2027(p: PendenciaNova, ref: AliquotaDeReferencia | null): bigint | null;
```

**Banco** (migrações `20261127100000_analise_*.sql`). Tudo com RLS ligada e sem política de escrita para `authenticated`; `GRANT` só por coluna.

```sql
create type public.severidade_pendencia   as enum ('bloqueia', 'corrigir', 'revisar');
create type public.situacao_pendencia     as enum ('aberta', 'corrigida', 'ignorada', 'obsoleta');
create type public.motivo_ignorar         as enum ('nao_se_aplica', 'risco_aceito', 'erro_do_conforma', 'outro');
create type public.resultado_analise      as enum ('conforme', 'com_pendencia', 'nao_apurado', 'fora_da_reforma');
create type public.tipo_nota_faltando     as enum ('numeracao', 'cliente_sem_nota');
create type public.situacao_nota_faltando as enum ('aberta', 'chegou', 'ignorada');
create type public.motivo_nota_faltando   as enum ('inutilizada', 'nao_emitida', 'outro');

-- 003: a chave composta que as novas tabelas usam para provar que nota e escritório combinam
alter table public.nota add constraint nota_escritorio_id_unico unique (escritorio_id, id);

analise        (id uuid pk, escritorio_id uuid, cliente_id uuid, nota_id uuid, resultado resultado_analise,
                simulado bool, versao_regras text, versao_motor jsonb, versao_motor_chave text,
                versao_leitor text, entrada_hash text check (entrada_hash ~ '^[0-9a-f]{64}$'),
                conferencias jsonb, itens jsonb, nao_apurado jsonb, duracao_ms int, criada_em timestamptz,
                unique (nota_id, versao_regras, versao_motor_chave, entrada_hash),
                foreign key (escritorio_id, nota_id) references nota (escritorio_id, id) on delete cascade)
                -- só inclusão: ninguém atualiza nem apaga (nem o service_role)
analise_atual  (nota_id uuid pk, escritorio_id uuid, cliente_id uuid, competencia date, analise_id uuid,
                resultado resultado_analise,
                primeira_conclusiva resultado_analise null check (primeira_conclusiva in ('conforme', 'com_pendencia')),
                simulado bool, pendencias_abertas int, pior_severidade severidade_pendencia null,
                atualizada_em timestamptz)       -- o que o painel lê: uma linha por nota
causa          (id uuid pk, escritorio_id uuid, cliente_id uuid, codigo text, chave text, simulado bool,
                severidade severidade_pendencia, situacao situacao_pendencia, motivo_ignorar motivo_ignorar null,
                baixada_em timestamptz null, baixada_por uuid null, pendencias_abertas int, pendencias_total int,
                notas_abertas int, primeira_emissao date, ultima_emissao date, criada_em, atualizada_em,
                unique (escritorio_id, cliente_id, codigo, chave, simulado))
pendencia      (id uuid pk, escritorio_id uuid, cliente_id uuid, nota_id uuid, causa_id uuid,
                analise_id uuid, primeira_analise_id uuid, codigo text, severidade severidade_pendencia,
                item int not null default 0, campo text not null default '',
                situacao situacao_pendencia, motivo_ignorar motivo_ignorar null, simulado bool,
                declarado text null, motor text null, unidade text null check (unidade in ('reais', 'percentual')),
                impacto_centavos bigint null, impacto_2027_centavos bigint null,
                dados jsonb not null default '{}' check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 4096),
                detectada_em timestamptz, baixada_em timestamptz null, baixada_por uuid null, atualizada_em timestamptz,
                unique (nota_id, codigo, item, campo))
nota_faltando  (id uuid pk, escritorio_id uuid, cliente_id uuid, tipo tipo_nota_faltando, modelo modelo_nota null,
                serie text not null default '', competencia date null, numero_de bigint null, numero_ate bigint null,
                situacao situacao_nota_faltando, motivo motivo_nota_faltando null, baixada_por uuid null,
                criada_em, atualizada_em)
                -- índices únicos parciais: (cliente, modelo, serie, numero_de) para numeração; (cliente, competencia) para cliente_sem_nota
config_simples_cliente   (cliente_id uuid pk, escritorio_id uuid, c_ativ_sn text null check (c_ativ_sn ~ '^[0-9]{2}$'),
                          atualizada_por uuid, atualizada_em timestamptz)
aliquota_simples_cliente (cliente_id uuid, competencia date, escritorio_id uuid, p_ibs numeric(10, 6), p_cbs numeric(10, 6),
                          atualizada_por uuid, atualizada_em timestamptz, primary key (cliente_id, competencia))
aliquota_referencia      (id uuid pk, vigencia_inicio date, vigencia_fim date null, uf char(2) null,
                          municipio_ibge char(7) null, cbs numeric(8, 4), ibs_estadual numeric(8, 4),
                          ibs_municipal numeric(8, 4), fonte text not null, cadastrada_em timestamptz)  -- global, só leitura
privado.numeracao_pendente (cliente_id uuid, modelo modelo_nota, serie text, primary key (cliente_id, modelo, serie))
```

- Todas as tabelas por escritório têm o `escritorio_id` e `select` só para `escritorio_id in (select privado.escritorios_do_usuario())`.
- `GRANT select` por coluna para `authenticated`. Nenhuma tabela recebe `insert`, `update` ou `delete` da pessoa.
- `analise.itens` (com a memória de cálculo) sai pela função de detalhe, não pelo `select` direto da lista.
- Gatilho `privado.encerrar_pendencias_da_nota()` em `nota` (`after update of situacao`): quando vira `cancelada`, as pendências abertas passam para `obsoleta` e as contagens são refeitas.
- Filas: usa a `analises` da 003. Nenhuma fila nova.

Funções (a lógica em `privado.*`; o wrapper `public.*` é `security definer`, com `set search_path = ''`, `revoke` de `public` e `anon`):

| Função pública | Quem executa | Comentário |
|---|---|---|
| `corrigir_causa(p_causa)`, `ignorar_causa(p_causa, p_motivo)`, `reabrir_causa(p_causa)` | `authenticated` (dono, analista) | `rpc:` baixa ou reabre a causa e devolve quantas pendências mudaram |
| `corrigir_pendencia(p_pendencia)`, `ignorar_pendencia(p_pendencia, p_motivo)`, `reabrir_pendencia(p_pendencia)` | `authenticated` (dono, analista) | `rpc:` idem, para uma pendência |
| `ignorar_nota_faltando(p_aviso, p_motivo)` | `authenticated` (dono, analista) | `rpc:` ignora o aviso |
| `salvar_simples_do_cliente(p_cliente, p_c_ativ_sn, p_aliquotas jsonb)` | `authenticated` (dono, analista) | `rpc:` grava atividade e alíquotas; registra na trilha |
| `pedir_reanalise(p_nota, p_cliente, p_competencia, p_id_requisicao)` | `authenticated` (dono, analista) | `rpc:` enfileira em `analises`, no máximo 5.000 |
| `placar_dos_clientes(p_competencia, p_cliente, p_responsavel)` | `authenticated` | `rpc:` uma linha de placar por cliente e competência |
| `detalhe_da_analise(p_nota)` | `authenticated` | `rpc:` análise atual, itens, pendências e as últimas 10 análises |
| `contexto_da_analise(p_nota)` | só `service_role` | o que o worker lê |
| `gravar_analise(p_escritorio, p_nota, p_analise jsonb)` | só `service_role` | grava análise, atualiza `analise_atual`, faz o upsert das pendências e das causas e marca a numeração; devolve `{ analise_id, criada }`; idempotente pela chave única |
| `notas_sem_analise(p_limite)` | só `service_role` | a varredura |
| `recalcular_numeracao(p_limite)`, `avaliar_clientes_sem_nota(p_competencia)` | só `service_role` | as rotinas de nota faltando |

Toda função que altera estado confere o papel por `privado.tem_papel` e a situação da conta, e devolve nulo quando a linha não é visível para quem chama.

**API** (contrato em `apps/web/shared/contratos/v1-analise.ts`; o `v1.ts` e o `v1-entrada.ts` não mudam)

```ts
import { z } from "zod";
import type { Decimal, VersaoMotor } from "@conforma/dominio/motor";
import type { CodigoDePendencia, DadosDaPendencia, MotivoNaoApurado, ResultadoDaAnalise,
              Severidade, SituacaoDaPendencia, MotivoParaIgnorar, ValoresDoItem, ItemComparado,
              Conferencias } from "@conforma/dominio/analise";

export const CODIGOS_DE_PENDENCIA = [
  "xml_fora_do_leiaute", "grupo_ibscbs_ausente", "classificacao_incompativel", "indicador_incompativel",
  "local_incidencia_diferente", "base_diferente", "desconto_fora_da_base", "ibs_esfera_errada",
  "ibs_diferente", "cbs_diferente", "arredondamento_um_centavo", "total_nao_fecha",
] as const;
export const SEVERIDADES = ["bloqueia", "corrigir", "revisar"] as const;
export const SITUACOES_DA_PENDENCIA = ["aberta", "corrigida", "ignorada", "obsoleta"] as const;
export const MOTIVOS_PARA_IGNORAR = ["nao_se_aplica", "risco_aceito", "erro_do_conforma", "outro"] as const;
export const RESULTADOS_DA_ANALISE = ["conforme", "com_pendencia", "nao_apurado", "fora_da_reforma"] as const;
export const MOTIVOS_NAO_APURADO = [
  "leitor_desatualizado", "nota_de_homologacao", "tributacao_nao_coberta", "nfse_prestador_do_simples",
  "mei_fora_do_escopo", "regime_ausente", "simples_nao_calculado", "aliquota_simples_ausente",
  "local_de_incidencia_nao_lido", "base_nao_calculada", "dado_ausente_na_nota", "consulta_do_motor_falhou",
  "erro_do_motor", "contrato_do_motor", "entrada_recusada_pelo_motor",
] as const;
export const TIPOS_DE_NOTA_FALTANDO = ["numeracao", "cliente_sem_nota"] as const;
export const MOTIVOS_DE_NOTA_FALTANDO = ["inutilizada", "nao_emitida", "outro"] as const;
export const MOTIVOS_DE_REGRA_DA_ANALISE = [
  "JA_BAIXADA", "NADA_PARA_BAIXAR", "ESCOPO_GRANDE", "CLIENTE_INATIVO", "COMPETENCIA_FUTURA",
] as const;
export const TETO_DA_REANALISE = 5000;

const pagina = z.coerce.number().int().min(1).default(1);
const porPagina = z.coerce.number().int().min(1).max(100).default(20);
const competencia = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const simNao = z.enum(["sim", "nao"]);
const percentual = z.string().regex(/^\d{1,3}(\.\d{1,6})?$/);

/* ---------- Entradas ---------- */

export const listarCausasConsulta = z.strictObject({
  situacao: z.enum(["aberta", "corrigida", "ignorada"]).default("aberta"),
  severidade: z.enum(SEVERIDADES).optional(),
  codigo: z.enum(CODIGOS_DE_PENDENCIA).optional(),
  clienteId: z.uuid().optional(),
  responsavelId: z.union([z.uuid(), z.literal("eu")]).optional(),
  competencia: competencia.optional(),
  simulado: simNao.optional(),
  ordem: z.enum(["severidade", "valor", "notas", "recentes"]).default("severidade"),
  pagina, porPagina,
});
export const listarPendenciasDaCausaConsulta = z.strictObject({
  situacao: z.enum(SITUACOES_DA_PENDENCIA).optional(), pagina, porPagina,
});
export const resumoConsulta = z.strictObject({ competencia: competencia.optional(), responsavelId: z.union([z.uuid(), z.literal("eu")]).optional() });
export const clientesDoResumoConsulta = z.strictObject({
  competencia: competencia.optional(), responsavelId: z.union([z.uuid(), z.literal("eu")]).optional(),
  ordem: z.enum(["conformidade", "abertas", "valor", "nome"]).default("abertas"), pagina, porPagina,
});
export const placarDoClienteConsulta = z.strictObject({ competencia: competencia.optional() });
export const listarNotasConsulta = z.strictObject({
  clienteId: z.uuid().optional(), competencia: competencia.optional(),
  resultado: z.enum([...RESULTADOS_DA_ANALISE, "sem_analise"]).optional(),
  motivo: z.enum(MOTIVOS_NAO_APURADO).optional(),
  modelo: z.enum(["nfe", "nfce", "nfse"]).optional(),
  numero: z.string().regex(/^\d{1,9}$/).optional(),
  comPendenciaAberta: simNao.optional(), pagina, porPagina,
});
export const buscarNotaEntrada = z.strictObject({ chave: z.string().regex(/^(\d{44}|\d{50})$/) });
export const semCorpo = z.strictObject({});
export const ignorarEntrada = z.strictObject({ motivo: z.enum(MOTIVOS_PARA_IGNORAR) });
export const listarFaltandoConsulta = z.strictObject({
  tipo: z.enum(TIPOS_DE_NOTA_FALTANDO).optional(), clienteId: z.uuid().optional(),
  situacao: z.enum(["aberta", "chegou", "ignorada"]).default("aberta"), pagina, porPagina,
});
export const ignorarFaltandoEntrada = z.strictObject({ motivo: z.enum(MOTIVOS_DE_NOTA_FALTANDO) });
export const salvarSimplesEntrada = z.strictObject({
  cAtivSN: z.string().regex(/^\d{2}$/).nullable(),
  aliquotas: z.array(z.strictObject({ competencia, pIBS: percentual, pCBS: percentual })).max(36).default([]),
});
export const reanalisarEntrada = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("nota"), notaId: z.uuid() }),
  z.strictObject({ tipo: z.literal("cliente"), clienteId: z.uuid(), competencia: competencia.optional() }),
]);

/* ---------- Respostas ---------- */

export type Descricao = { titulo: string; oQueEstaErrado: string; impacto: string; orientacao: string };

export type Pendencia = {
  id: string; causaId: string; notaId: string; clienteId: string;
  nota: { id: string; numero: string; modelo: "nfe" | "nfce" | "nfse"; serie: string | null; emitidaEm: string }; // sem chave de acesso nem dado de pessoa
  codigo: CodigoDePendencia; severidade: Severidade;
  item: number | null;                        // null = a nota inteira
  campo: string | null;
  situacao: SituacaoDaPendencia; motivoParaIgnorar: MotivoParaIgnorar | null;
  simulado: boolean;
  declarado: Decimal | null; motor: Decimal | null; unidade: "reais" | "percentual" | null;
  impacto: Decimal | null; impacto2027: Decimal | null;   // reais, "1234.56"
  dados: DadosDaPendencia;                    // marcadores da 006 vêm daqui
  descricao: Descricao;                       // já em pt-BR, para a tela
  detectadaEm: string; baixadaEm: string | null; baixadaPor: string | null;
};

export type Causa = {
  id: string; clienteId: string; clienteNome: string;
  codigo: CodigoDePendencia; severidade: Severidade; simulado: boolean;
  situacao: SituacaoDaPendencia;
  motivoParaIgnorar: MotivoParaIgnorar | null;
  exemplo: Descricao;                         // da pendência mais recente da causa
  notasAbertas: number; notasTotal: number; pendenciasAbertas: number; pendenciasTotal: number;
  valorEmJogo: Decimal | null; valorEmJogo2027: Decimal | null;
  primeiraEmissao: string; ultimaEmissao: string;        // yyyy-MM-dd
  baixadaEm: string | null; baixadaPor: string | null;
};

export type Placar = {
  competencia: string | null;
  notasConferidas: number; conformes: number; comProblema: number;
  conformidadeBp: number | null;                          // 9730 = 97,30%; null quando não há nota conferida
  abertas: number; corrigidas: number; ignoradas: number;
  porSeveridade: Record<Severidade, { apontadas: number; abertas: number }>;
  causasAbertas: number;
  naoApuradas: number; simuladas: number; foraDaReforma: number; semAnalise: number;
  notasFaltando: number;
  valorEmJogo: Decimal; valorEmJogo2027: Decimal | null;
  valorConferido: Decimal;                                // CBS + IBS destacados nas notas conferidas da competência
  avaliacao: { corrigidas: number; ignoradasPorDiscordancia: number; abertas: number };
};
export type ResumoDaCarteira = { competencia: string | null; geral: Placar };
export type ResumoDoCliente = {
  clienteId: string; clienteNome: string; responsavelId: string | null; placar: Placar;
  versoesDoMotor: VersaoMotor[];                          // versões usadas nas análises da competência
};

export type NotaAnalisada = {
  id: string; clienteId: string; clienteNome: string; modelo: "nfe" | "nfce" | "nfse";
  numero: string; serie: string | null; chaveMascarada: string; emitidaEm: string; competencia: string;
  valorTotal: Decimal; resultado: ResultadoDaAnalise | "sem_analise";
  motivosNaoApurado: MotivoNaoApurado[];
  simulado: boolean; pendenciasAbertas: number; piorSeveridade: Severidade | null;
};
export type NaoApuradoDaNota = {
  item: number | null; motivo: MotivoNaoApurado; codigoDoMotor: string | null; descricao: string;
};
export type AnaliseDaNota = {
  nota: NotaAnalisada & { xmlDisponivel: boolean; situacao: "lida" | "cancelada" | "fora_da_reforma" | "recebida" };
  espera: "na_fila" | "cliente_pausado" | "conta_sem_acesso" | "nao_analisavel" | null;
  analise: {
    id: string; resultado: ResultadoDaAnalise; simulado: boolean; criadaEm: string;
    versaoRegras: string; versaoDoLeitor: string;
    motor: { regimeRegular: VersaoMotor | null; simplesNacional: VersaoMotor | null };
    conferencias: Conferencias; primeiraConclusiva: "conforme" | "com_pendencia" | null;
  } | null;
  itens: ItemComparado[];                                  // nota × motor, e a memória de cálculo
  totais: { declarado: { vBC: Decimal | null; vIBS: Decimal | null; vCBS: Decimal | null }; motor: { vBC: Decimal | null; vIBS: Decimal | null; vCBS: Decimal | null } | null };
  pendencias: Pendencia[];
  naoApurado: NaoApuradoDaNota[];
  historico: { analiseId: string; criadaEm: string; resultado: ResultadoDaAnalise; motorApp: string | null }[]; // até 10
};
export type NotaFaltando = {
  id: string; clienteId: string; clienteNome: string; tipo: "numeracao" | "cliente_sem_nota";
  modelo: "nfe" | "nfce" | null; serie: string | null; competencia: string | null;
  numeroDe: string | null; numeroAte: string | null;      // texto: o número pode passar de 2^53
  situacao: "aberta" | "chegou" | "ignorada"; motivo: "inutilizada" | "nao_emitida" | "outro" | null;
};
export type SimplesDoCliente = {
  clienteId: string; cAtivSN: string | null;
  aliquotas: { competencia: string; pIBS: string; pCBS: string }[];
};
export type ResultadoDaBaixa = { alteradas: number };
export type ReanaliseEnfileirada = { enfileiradas: number };
export type ItemDoCatalogo = { codigo: CodigoDePendencia; titulo: string; severidade: Severidade; campos: string[] };
export type AtividadeSimples = { cAtivSN: string; nome: string };
export type ItemDosMotivos = { motivo: MotivoNaoApurado; titulo: string; oQueFazer: string };

/* ---------- Rotas ---------- */

export const ROTAS_V1_ANALISE = {
  catalogo: "/api/v1/analise/catalogo",                              // GET → { pendencias: ItemDoCatalogo[], motivos: ItemDosMotivos[], atividadesSimples: AtividadeSimples[], versaoRegras }
  resumo: "/api/v1/analise/resumo",                                  // GET resumoConsulta → ResumoDaCarteira
  clientes: "/api/v1/analise/clientes",                              // GET clientesDoResumoConsulta → lista de ResumoDoCliente
  placarDoCliente: (id: string) => `/api/v1/clientes/${id}/placar`,  // GET placarDoClienteConsulta → ResumoDoCliente  (a 007 lê por aqui)
  causas: "/api/v1/causas",                                          // GET listarCausasConsulta → lista de Causa
  causa: (id: string) => `/api/v1/causas/${id}`,                     // GET → Causa
  pendenciasDaCausa: (id: string) => `/api/v1/causas/${id}/pendencias`, // GET listarPendenciasDaCausaConsulta → lista de Pendencia
  corrigirCausa: (id: string) => `/api/v1/causas/${id}/corrigir`,    // POST semCorpo → 200 ResultadoDaBaixa
  ignorarCausa: (id: string) => `/api/v1/causas/${id}/ignorar`,      // POST ignorarEntrada → 200 ResultadoDaBaixa
  reabrirCausa: (id: string) => `/api/v1/causas/${id}/reabrir`,      // POST semCorpo → 200 ResultadoDaBaixa
  corrigirPendencia: (id: string) => `/api/v1/pendencias/${id}/corrigir`, // POST semCorpo → 200 ResultadoDaBaixa
  ignorarPendencia: (id: string) => `/api/v1/pendencias/${id}/ignorar`,   // POST ignorarEntrada → 200 ResultadoDaBaixa
  reabrirPendencia: (id: string) => `/api/v1/pendencias/${id}/reabrir`,   // POST semCorpo → 200 ResultadoDaBaixa
  notas: "/api/v1/notas",                                            // GET listarNotasConsulta → lista de NotaAnalisada
  buscarNota: "/api/v1/notas/buscar",                                // POST buscarNotaEntrada → NotaAnalisada | null
  analiseDaNota: (id: string) => `/api/v1/notas/${id}/analise`,      // GET → AnaliseDaNota  (a 006 lê por aqui)
  faltando: "/api/v1/analise/faltando",                              // GET listarFaltandoConsulta → lista de NotaFaltando
  ignorarFaltando: (id: string) => `/api/v1/analise/faltando/${id}/ignorar`, // POST ignorarFaltandoEntrada → 200 NotaFaltando
  reanalisar: "/api/v1/analise/reanalisar",                          // POST reanalisarEntrada → 202 ReanaliseEnfileirada
  simplesDoCliente: (id: string) => `/api/v1/clientes/${id}/simples`, // GET → SimplesDoCliente · PUT salvarSimplesEntrada → SimplesDoCliente (substitui a lista inteira de alíquotas: o que não vier é apagado)
} as const;
```

- Recusa de regra de negócio é 422 `REGRA_DE_NEGOCIO` com `detalhes: [{ campo, codigo }]`, código de `MOTIVOS_DE_REGRA_DA_ANALISE`; conta suspensa devolve `CONTA_SUSPENSA` (008). Nota ou causa de outro escritório devolve 404.
- Valores em reais saem como `Decimal` em texto (`"1234.56"`); a tela formata como R$ 1.234,56. Datas saem em ISO; a tela formata dd/MM/yyyy.
- Lista usa o envelope `RespostaLista<T>` do `v1.ts`.
- O que cada feature consome:
  - **005:** `catalogo`, `reanalisar`, `resumo`, `clientes`, `causas`, `pendenciasDaCausa`, `corrigir/ignorar/reabrir`, `notas`, `buscarNota`, `faltando`, `simplesDoCliente`.
  - **006:** `analiseDaNota` (valores da nota × motor em `itens`, memória de cálculo, versão do motor, `codigoDoMotor` em `dados`) e `corrigir/ignorar/reabrir` da pendência; os marcadores da 017 saem de `Pendencia.dados`, `declarado` e `motor`.
  - **007:** `placarDoCliente` por competência (o placar do PDF) e `causas` do cliente.
  - **013:** `resumo` e `causas` com `responsavelId = "eu"`.
  - **018:** `analise.versaoMotor` e `analiseDesatualizada`.

**Worker** (`apps/worker/src/analise/`)

```ts
// mensagem da fila `analises` (acréscimo compatível com a 003)
const esquemaDaAnalise = z.strictObject({
  notaId: z.uuid(), escritorioId: z.uuid(), idRequisicao: z.string().max(100),
  motivo: z.literal("reanalise").optional(),
});
// rotinas (fila `rotinas`): "varrer_analises" · "conferir_numeracao" · "conferir_cliente_sem_nota"
// ambiente: ANALISE_CONCORRENCIA (padrão 8); nenhuma chave nova
```

### Testes esperados

- **Domínio** (`packages/dominio/src/analise`), com motor simulado e os mesmos números da prova:
  - decimais em `BigInt`: soma, diferença em centavos, comparação de alíquota com zeros à direita;
  - uma nota por causa do catálogo, NF-e e NFS-e (as 21 da prova, as 8 causas e as duas da NFS-e), além de "sem pendência";
  - item sem grupo, desconto fora da base, esfera trocada, um centavo, total, e nota sem `IBSCBSTot`;
  - NFS-e: indicador inválido com e sem o indicador na lista, classificação inválida, local 1 a 4 e 5 a 7, base nula, prestador do Simples;
  - Simples: com e sem alíquota, sem atividade, CRT 3 e 4, e item só com VSN-004;
  - 2027: com linha, sem linha, nota `CALCULO_SIMULADO`;
  - REG-028 vira `fora_da_reforma`; `INDISPONIVEL` devolve `AnaliseAdiada`; versões diferentes na mesma nota;
  - grupos não cobertos viram `tributacao_nao_coberta`;
  - chave da causa só com caracteres permitidos e sem valor em reais; `dados` com campo fora da lista é recusado;
  - catálogo completo e sem algarismo em título e orientação; `descrever` formata R$ 1.234,56;
  - `buracosDeNumeracao`: 18.200 e 18.202, sequência sem buraco, intervalo grande, número repetido;
  - `analiseDesatualizada` e `projetar2027`.
- **Leitor 2.0.0:** as amostras oficiais e as sintéticas trazem os campos novos; os testes da 003 continuam verdes.
- **Worker:**
  - mensagem repetida gera uma análise; versão nova gera outra;
  - motor fora do ar: nada gravado e mensagem devolvida;
  - cliente pausado e conta suspensa: nada gravado, e a varredura retoma;
  - cancelamento depois da análise;
  - sonda de log: CPF, nome e descrição fictícios não aparecem;
  - 5.000 notas em até 90 s (integração); nota de 990 itens (integração).
- **Rotas:** papel (`leitura` não escreve), limites (`reanalise`, `busca_de_nota`), Zod estrito (campo extra é 400), conta suspensa, 404 entre escritórios, `contrato.test.ts` cobrindo as rotas novas.
- **pgTAP** (faixa 62 a 69; a 60 e a 61 já são das correções pós-onda 2):
  - `62_analise_isolamento`: as tabelas novas, A não vê B;
  - `63_analise_papeis_e_grants`: leitura não escreve; nenhuma escrita direta; `rpc:` nas funções de `authenticated`;
  - `64_analise_gravar`: idempotência, `primeira_conclusiva` fixa, dados fora da lista recusados, `dados` acima de 4 KB recusado;
  - `65_analise_estados`: corrigir, ignorar, reabrir, auditoria, conta suspensa;
  - `66_analise_causas`: seis notas, uma causa; causa baixada e nota atrasada; causa baixada e nota nova reabre;
  - `67_analise_metricas`: definições da seção de métricas, inclusive `conformes + comProblema = notasConferidas`;
  - `68_analise_nota_faltando`: reconciliação e `ignorada` herdada;
  - `69_analise_cancelamento_e_referencia`: gatilho de cancelamento e `aliquota_referencia` só leitura.
- **Integração** (motores de verdade, no CI): as 21 da prova com o gabarito do `manifesto.json`, a nota da rejeição 1091, o corpus do Simples, 5.000 notas e a nota de 990 itens.
- **e2e** (pela API, sem tela): importar um lote com 6 notas da mesma causa, ver 1 causa, corrigir, conferir o placar; nota faltando; reanálise.

### Fronteira de arquivos

- **Escreve:**
  - `packages/dominio/src/analise/**`
  - `apps/worker/src/analise/**`
  - `apps/web/shared/contratos/v1-analise.ts`
  - `apps/web/server/analise/**` (portas, serviço e dependências reais, como em `server/plano`)
  - `apps/web/app/api/v1/{causas,pendencias}/**`, `apps/web/app/api/v1/analise/**`, `apps/web/app/api/v1/clientes/[id]/{placar,simples}/**`, `apps/web/app/api/v1/notas/route.ts`, `apps/web/app/api/v1/notas/buscar/**` e `apps/web/app/api/v1/notas/[id]/analise/**`
  - `supabase/migrations/20261127100000_analise_*.sql` e `supabase/testes/62_*` a `69_*`
  - `e2e/analise-*.spec.ts`
- **Pontos de contato pequenos, listados no PR:**
  - leitor 2.0.0 em `packages/dominio/src/nota/{ler-nota.ts,tipos.ts,index.ts}` e nos testes e amostras dele (é da 003; entra pela regra da própria 003);
  - as duas regras novas de `apps/web/server/limites.ts` já entram em a base do piloto (commit do coordenador antes das frentes paralelas); a 004 não escreve no arquivo;
  - uma linha em `apps/worker/src/modulos.ts` para registrar o módulo;
  - uma linha em `.env.example` (`ANALISE_CONCORRENCIA`);
  - a constraint `nota_escritorio_id_unico` e o gatilho de cancelamento, em arquivo da 004, sobre a tabela `nota` da 003.
- **Não escreve:** `packages/motor-receita/**` e `packages/dominio/src/motor/**` (002; se o adaptador precisar mudar, a frente para e pede), `apps/web/features/**` e `apps/web/app/(logado)/**` (005, 006, 007), `apps/worker/src/entrada/**`, `apps/worker/src/fila.ts`, `v1.ts`, `v1-entrada.ts`, `apps/web/server/{ia,whatsapp,plano,entrada}/**`.
- **Ordem com as frentes paralelas:** 005, 006 e 007 só precisam do contrato. Por isso o primeiro PR da 004 leva `tipos.ts`, `v1-analise.ts`, o catálogo estático e as migrações das tabelas, sem lógica. Quando ele entrar na `main`, as três começam com dados de teste.

### Decisões para o Alberto

Enquanto a decisão não vem, vale o comportamento seguro da coluna do meio.

| # | Decisão | Comportamento seguro até a resposta (e recomendação) | Responsável | Resposta e data |
|---|---|---|---|---|
| 1 | Severidades do catálogo (bloqueia, corrigir, revisar) | Valem as da tabela do catálogo (o que o motor recusa é "bloqueia"). O contador do piloto confirma na primeira rodada; trocar é mudar `VERSAO_REGRAS` | Alberto, com o contador do piloto | |
| 2 | Um centavo conta contra a conformidade? | Conta, como "revisar", e se ignora de uma vez pela causa. Reavaliar com o piloto | Alberto | Conta, como revisar, ignorável pela causa. Alberto, 24/11/2026 |
| 3 | A pendência **ignorada** sai das abertas e aparece à parte (a 000 diz só "com problema menos corrigidas") | Sai das abertas e é mostrada separada, para não inflar nem esconder | Alberto | |
| 4 | Simples no MVP: a 000 diz "alíquota efetiva informada pelo escritório" no escopo e "só atividade, classificação e conta" na exploração | Atividade obrigatória para conferir; alíquota por competência opcional; sem ela, só atividade e classificação e a nota fica "não apurado". A tela de preencher é da 005 | Alberto | Atividade obrigatória, alíquota por competência opcional; sem alíquota, o valor fica "não apurado". Alberto, 25/11/2026 |
| 5 | Nota do Simples sem o grupo IBS/CBS gera `grupo_ibscbs_ausente`? Não se sabe o que o emissor Simples declara | Não gera no MVP; só valem os erros do motor e o total. Confirmar com notas reais do piloto | Alberto e o contador do piloto | |
| 6 | Tabela de alíquotas de referência de 2027: quem cadastra e com quais valores (a Receita ainda não publicou) | Fica vazia. Nota de 2027 usa a declarada, `simulado` e "alíquota não verificada". O Alberto cadastra por migração, com `fonte` e data | Alberto | |
| 7 | Causa baixada e nota atrasada | Nota emitida até a data da baixa nasce baixada; nota emitida depois reabre a causa | Alberto | |
| 8 | "Valor em jogo em 2027" (promessa do MVP na 000) | `valorEmJogo` (impacto de hoje) sai pronto. A projeção para 2027 só para `base_diferente` e `desconto_fora_da_base`: diferença de base × (CBS + IBS estadual + IBS municipal da tabela). As demais ficam fora e a tela diz "projeção parcial". A prévia completa é a 014 | Alberto | Projeção parcial, só para `base_diferente` e `desconto_fora_da_base`, com o aviso "projeção parcial". Alberto, 25/11/2026 |
| 9 | Nota faltando por numeração na NFS-e | Fora do MVP: contiguidade do `nNFSe` por prestador não confirmada. Revisar com amostra real | Alberto | |
| 10 | Autorização do lote real | Sem ele, as taxas de conformidade, de não apurado e de discordância saem do piloto. As consultas do piloto ficam prontas | Alberto (dono dos dados) | |
| 11 | Nota de homologação | Não é analisada (`nota_de_homologacao`) e fica fora do placar | Alberto | |
| 12 | Aprovar o leitor 2.0.0 na pasta da 003 e a constraint e o gatilho sobre `nota` | Aprovados como pontos de contato. Não há dado real em produção, então notas antigas só precisam ser reenviadas | Alberto | |
| 13 | Quem pode ignorar | Dono e analista, com motivo e trilha. Alternativa: só o dono ignora o que "bloqueia" | Alberto | Dono e analista, com motivo e trilha; `leitura` não ignora. Alberto, 25/11/2026 |

## Fase 2 — Exploração

Achados da codebase em 24/11/2026:

- **O que já existe e se reaproveita**
  - A fila `analises` e a função `gravar_nota` (003) já enfileiram `{ notaId, escritorioId, idRequisicao }` para nota `lida`. Nada a mudar na 003 para a fila.
  - O adaptador entrega tudo que a análise precisa, com `versao` em toda resposta de sucesso. `Calculo.erros` vem sempre vazio: os erros da operação chegam como falha (`Resposta` com `ok: false`).
  - `definirRota`, `limites.ts`, `exigeContaAtiva` e o envelope vêm da 001 e da 008. `privado.situacao_da_conta` e `privado.cabe_no_plano` já existem.
  - O corpus `packages/motor-receita/testes/corpus/prova` já tem as 21 entradas, e o harness `conferir.py` é a referência de cada conta desta spec.
- **O que falta e vira pedido ao leitor (2.0.0):**
  - o CRT inteiro (hoje só `simples: crt !== "3"`);
  - o `cMunFG` (o `municipioIbge` do emitente é o do endereço, que pode diferir);
  - o dia da competência da NFS-e (hoje só `yyyy-MM`);
  - `cLocIncid` e o município do destinatário do grupo IBSCBS;
  - a compra governamental e os grupos que a prova não cobriu.
- **Como o motor do Simples recusa** (lido no código, `ProcessadorItemSimples`): erro de classificação é coletado antes da alíquota. A alíquota só é exigida se a atividade é válida e o tipo de receita exige, e sem ela o item sai com VSN-004 ou VSN-006. Atividade ausente ou desconhecida é `NAO_CALCULADO` com `motivoEstado`, sem erro. A suíte de integração confirma isso contra o corpus do Simples (casos 06 a 09) antes de a regra ir para a `main`.
- **Para evitar:**
  - `processarUmaVez` trata uma mensagem por vez, então concorrência não vem de `quantidade`: vem dos 8 consumidores;
  - as faixas pgTAP 60 e 61 já estão tomadas;
  - o log do `definirRota` guarda só o caminho, mas a chave de acesso na query ainda poderia cair em log de proxy, por isso a busca por chave é `POST`.
- **A resolver na implementação:** os nomes dos elementos do XML para os campos novos do leitor, com as amostras oficiais (`prova-motor/amostras/oficiais/`); e confirmar com amostra real o que o emitente do Simples declara no grupo IBS/CBS (decisão 5).

## Fase 3 — Plano + TDD  [PORTÃO 2: aprovado pelo Alberto em 25/11/2026]

| # | Passo | Teste vermelho primeiro | Quem |
|---|---|---|---|
| 0 | **Contrato:** `tipos.ts`, `v1-analise.ts`, catálogo estático e migrações das tabelas (sem lógica). Libera 005, 006 e 007 | `contrato.test.ts` das rotas novas; catálogo completo e sem algarismo; pgTAP 62 e 63 | dev-backend, banco-supabase |
| 1 | **Leitor 2.0.0** (ponto de contato com a 003) | amostras oficiais e sintéticas com os campos novos; os testes da 003 seguem verdes | dev-backend |
| 2 | **Domínio puro I:** decimais, chave da causa, `descrever`, `buracosDeNumeracao`, `projetar2027`, `analiseDesatualizada` | as contas e os casos da lista de testes do domínio | dev-backend |
| 3 | **Domínio puro II:** `analisarNota` com motor simulado: NF-e e NFC-e, NFS-e, Simples, 2027, bordas | uma nota por causa (as 21 da prova), "não apurado" nunca é conforme, `INDISPONIVEL` adia, versões diferentes | dev-backend |
| 4 | **Banco:** funções (`gravar_analise` idempotente, estados, causas, gatilho de cancelamento, placar, detalhe, nota faltando, reanálise) | pgTAP 64 a 69 | banco-supabase |
| 5 | **Rotas e serviços** da API, com os limites novos | papel, limite, Zod estrito, conta suspensa, 404 entre escritórios | dev-backend |
| 6 | **Worker:** consumidor com 8 laços, varredura, numeração, cliente sem nota, `aquecer()` | idempotência, motor fora do ar, pausado e suspensa, sonda de log | dev-backend |
| 7 | **Integração com os motores de verdade** (CI): as 21 da prova, a rejeição 1091, o corpus do Simples, 5.000 notas e a nota de 990 itens | gabarito do `manifesto.json`; 90 s; visibilidade de 120 s | dev-backend, qa-e2e |
| 8 | **e2e pela API** e revisão de segurança e LGPD | seis notas, uma causa, baixa; sonda de CPF e nome em todas as tabelas e logs; matriz de papéis | qa-e2e, seguranca-lgpd |
| 9 | **Consultas do piloto** (guardadas fora do repositório público): não apurado por motivo, maior cliente por competência, itens por nota (o máximo), causas por cliente, taxa de discordância | rodam contra o banco de teste e devolvem só contagens | banco-supabase |

Paralelo: 0, 1, 2 e 4 (tabelas) correm juntos; 3 depende de 2; 4 (funções) depende de 0; 5 depende de 0 e 4; 6 depende de 1, 3 e 4; 7 depende de 6; 8 e 9 fecham. As fatias verticais entregáveis, cada uma revisável sozinha, são: (a) contrato, (b) domínio, (c) banco, (d) API, (e) worker, (f) provas com motor real.

### Dependências

- **002:** o contrato da porta `MotorCalculo` e o adaptador, congelados.
- **003:** `nota`, `nota.lida`, a fila `analises`, `gravar_nota` e o leitor (que ganha a versão 2.0.0).
- **001 e 008:** papéis, RLS, `definirRota`, `exigeContaAtiva`, situação do cliente e da conta.
- **Libera:** 005, 006, 007 (no contrato do passo 0), 013 (resumo da manhã) e 018 (versão do motor por análise).
