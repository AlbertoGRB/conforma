# Prova do motor — resultado (24/11/2026)

Fase 2 (Explorar) do Conforma, depois do Portão 1. O objetivo era provar que os motores da Receita sobem fora da API piloto, que dão o número certo e que conseguem apontar as causas que o protótipo promete ao contador. Também era preciso medir quanto aguentam.

Resumo: **os dois motores sobem, passam em todos os testes oficiais e reproduzem os exemplos da Receita ao centavo.** Com um leitor de XML de prova (NF-e, NFC-e e NFS-e nacional), o motor apontou a causa certa em **21 de 21 notas sintéticas**: 10 NF-e e 11 NFS-e, cobrindo as 8 causas do protótipo e 2 causas novas da NFS-e. Num computador de escritório, confere de **125 a 200 notas por segundo**. Falta o lote real, que depende de autorização do dono dos dados.

## O que rodou

| Item | Regime geral | Simples Nacional |
|---|---|---|
| Versão (tag fixada) | 1.7.2 (commit 32df719) | 1.0.2 (commit f90b652) |
| Testes oficiais | 1.314 rodados, 0 falhas, 0 erros, 10 ignorados | 376 rodados, 0 falhas, 0 erros |
| Base de dados | `calculadora-pro.db` gerada pelo Flyway (5,6 MB) | idem, versão V0073 (tabela de classificações de 30/10/2026) |
| Subida | 9,4 s | 8,3 s |
| Memória depois da carga | cerca de 570 MB (com `-Xmx1g`) | cerca de 565 MB |
| Portas usadas aqui | API 8080, gestão 9111 | API 8082, métricas 9103 |

Ambiente: Windows 11, 16 núcleos lógicos, 32 GB e JDK Temurin 25.0.5 portátil em `ferramentas/jdk` (sha256 conferido, nada instalado no sistema). Não havia Docker na máquina. A imagem Docker fica para a spec 002.

## O número bate

- **Regime geral:** o exemplo oficial de `docs/exemplos.md` (arroz da cesta básica, cerveja com IS, serviço de educação com redução de 60% e um item com erro) saiu igual ao documentado. Base de R$ 1.465,00, CBS de R$ 56,76, IBS de R$ 0,64 e IS de R$ 15,00. O erro REG-011 caiu no item 4. A resposta veio em 0,31 s.
- **Simples Nacional:** o exemplo do teste oficial (CRT 1, atividade 01, base de R$ 950,00) deu IBS de R$ 11,88 e CBS de R$ 26,12, como no teste.
- **Base unificada:** com R$ 1.000,00 de produto e R$ 100,00 de desconto, a base de 2026 é R$ 900,00.
- **Alíquotas de referência de 2026** no motor: CBS 0,9%, IBS estadual 0,1% e IBS municipal 0,0% (ano de teste). Para 2027 não há alíquota cadastrada; o cálculo exige `aliquotasNominais` e sai como simulado.

## O motor aponta as causas do protótipo

A pasta `harness/` tem dois scripts em Python, sem dependências. Eles são código de prova, não código de produto.

- `gerar_sinteticas.py` parte da NF-e de modelo do repositório da Receita. O próprio motor escreve o grupo IBS/CBS de cada item (`/regime-geral` seguido de `/xml/generate`). Só depois o script injeta um erro conhecido em cada nota e grava o gabarito em `manifesto.json`.
- `conferir.py` lê cada XML e valida o leiaute (`/xml/validate`). Para cada item, recalcula a base (`/base-calculo/base-calculo-unificada`) e o imposto (`/observabilidade/regime-geral`), compara com o declarado e confere o total. Lê só campos fiscais: nome, CPF, endereço e telefone nunca são lidos.

Resultado com as 10 notas sintéticas: **10 de 10 com exatamente a causa esperada.**

| Nota | Erro injetado | O que o Conforma mostraria |
|---|---|---|
| 18.300 | nenhum | sem pendência |
| 18.301 | CBS a 1,00% | CBS diferente: declarada R$ 10,00 (1,00%), motor R$ 9,00 (0,90%) |
| 18.302 | IBS no município em vez do estado | IBS na esfera errada: estadual 0,00% e municipal 0,10%; o motor usa 0,10% e 0,00% |
| 18.303 | notebook declarado como cesta básica | Classificação incompatível: REG-011, NCM 84713012 não vinculada ao cClassTrib 200003 |
| 18.304 | desconto não abatido | Desconto fora da base: base declarada R$ 1.000,00, motor R$ 900,00 |
| 18.305 | total da CBS somado errado | Total não fecha: total de CBS declarado R$ 14,00, soma dos itens R$ 9,00 |
| 18.306 | item sem o grupo IBSCBS | Grupo IBS/CBS ausente no item 2 |
| 18.307 | CBS com 1 centavo a mais | Arredondamento de 1 centavo: R$ 9,01 declarado, motor R$ 9,00 |
| 18.308 | tags fora de ordem | XML fora do leiaute: linha 118, coluna 29, era esperado CST |
| 18.309 | nenhum, emissão em 2027 | sem pendência, marcada como número simulado |

## NFS-e do padrão nacional

Na NFS-e, o emissor só declara a classificação na DPS: CST, cClassTrib e o indicador de operação (`cIndOp`). A base e os valores de IBS e CBS vêm no `infNFSe`, calculados por quem gera a nota. O leitor confere cinco coisas:

1. **Leiaute:** `/xml/validate?tipo=nfse&subtipo=nota`.
2. **Indicador × classificação × NBS:** `/nfse/indicador-operacao/validate`. Quando o trio não vale, o leitor diz qual parte errou. Se o `cIndOp` não está na lista do NBS, o problema é o indicador. Se está, é a classificação, e o leitor mostra as admitidas (`/nfse/situacoes-classificacoes-tributarias`).
3. **Local de incidência:** `/nfse/local-operacao` diz, pelo `cIndOp`, de onde sai o município (tomador, prestador, local da prestação…). O leitor busca esse município na nota e compara com o `cLocalidadeIncid` declarado. Só é conferido quando o trio do passo 2 vale.
4. **Base:** `/base-calculo/base-calculo-unificada-nfse` (serviço menos desconto incondicional, ISS, PIS e COFINS).
5. **Imposto:** `/observabilidade/regime-geral` com o NBS, `tpDoc` 91 e o município de incidência declarado. Se a nota tiver ente governamental, entra `gCompraGov`.

Achado importante: **a observabilidade sozinha não pega o indicador nem a classificação errada da NFS-e.** Ela calculou sem erro uma obra com cClassTrib 000001. Só a rota de validação do indicador recusou a combinação. Por isso, no produto, o adaptador de NFS-e precisa chamar as duas.

As NFS-e sintéticas têm prestador em Londrina (PR) e tomador em São Paulo (SP), com serviço de suporte em TI (NBS 115013000) e `cIndOp` 100301, em que o IBS vai para o endereço do tomador.

| Nota | Erro injetado | O que o Conforma mostraria |
|---|---|---|
| 500 | nenhum | sem pendência |
| 501 | CBS a 1,00% | CBS diferente: declarada R$ 9,80 (1,00%), motor R$ 8,82 (0,90%) |
| 502 | IBS para o município do prestador | Local de incidência diferente: declarado 4113700; pelo cIndOp 100301 (endereço do tomador) é 3550308 |
| 503 | indicador de serviço sobre imóvel | Indicador incompatível: cIndOp 020201 não serve para o NBS 115013000; válidos 050101 a 050104 e 100301 |
| 504 | obra sem a redução de imóveis | Classificação incompatível: 000001 não é admitida para o NBS 101011100; admitidas 200045 e 200046 |
| 505 | desconto incondicional não abatido | Desconto fora da base: base declarada R$ 982,00, motor R$ 882,00 |
| 506 | CBS com 1 centavo a mais | Arredondamento de 1 centavo: R$ 8,83 declarado, motor R$ 8,82 |
| 507 | IBS total somado errado | Total não fecha: IBS total R$ 1,98, soma de estado e município R$ 0,98 |
| 508 | tags fora de ordem | XML fora do leiaute: linha 143, coluna 29, era esperado CST |
| 509 | prestador do Simples | Conferir à mão: o motor do Simples ainda só cobre NF-e e NFC-e |
| 510 | nenhum, competência 2027 | sem pendência, marcada como número simulado |

**As amostras oficiais da Receita também passaram pelo leitor** (`amostras/oficiais/`):

- A NFS-e de modelo com IBSCBS declara o `cIndOp` 070101 para um NBS de construção (101011100), para o qual o único indicador válido é 020201. A classificação 000001 também não é admitida para esse NBS. É uma amostra de leiaute, mas mostra que o erro é fácil de cometer.
- A NFS-e sem IBSCBS cai em "grupo ausente".
- A NF-e de modelo é de 2025, antes da vigência: o motor responde REG-028 (tpDoc 55 fora de vigência em 2025-09-01). O produto precisa tratar nota anterior a 2026 como "fora da reforma", e não como pendência.

## Quanto aguenta

Mil notas de 5 itens cada, com 7 chamadas ao motor por nota (1 de leiaute, 5 de base e 1 de cálculo). O cliente e o motor rodaram na mesma máquina.

| Threads | Notas por segundo | Por nota (mediana / p95) | Chamada ao motor (mediana / p95) |
|---|---|---|---|
| 4 (motor frio) | 63 | 62 / 92 ms | 3,6 / 24,3 ms |
| 8 | 188 | 41 / 56 ms | 4,6 / 10,5 ms |
| 16 | 205 | 76 / 96 ms | 9,5 / 16,2 ms |

O ganho acaba perto de 8 threads. O primeiro lote depois da subida é mais lento por causa do aquecimento da JVM, então o worker deve mandar uma nota de aquecimento ao subir o motor.

Rodada posterior, com `tpDoc` na entrada (8 threads, três rodadas cada):

| Lote | Chamadas por nota | Notas por segundo |
|---|---|---|
| 1.000 NF-e de 5 itens, com `tpDoc` 55 | 7 | 112 a 140 |
| 1.000 NFS-e, com `tpDoc` 91 | 5 (leiaute, indicador, local, base e imposto) | 143 a 207 |

Informar o `tpDoc` faz o motor conferir se a classificação é admitida para aquele tipo de documento, e isso custa uns 30% de vazão na NF-e. Vale manter, porque é uma conferência a mais e ainda sobra folga. O mês inteiro do escritório de exemplo do protótipo (3.482 notas) cabe em menos de 30 s numa instância.

## O que a prova mostrou que o Conforma precisa fazer

1. **Nenhum endpoint lê uma NF-e pronta e compara.** O único que recebe XML é `/xml/validate`, que confere só o leiaute. Ler o XML, montar a entrada e comparar o declarado com o recalculado é trabalho do Conforma. Fica no worker, feature 004.
2. **A partir de 2027, a alíquota errada não é detectável só com o motor.** Ele exige `aliquotasNominais` e calcula com o que receber. Usar a alíquota declarada na nota confere redução, classificação, base e total, mas não a alíquota. Enquanto a Receita não publicar as alíquotas, o Conforma precisa de uma tabela própria de referência, mantida por nós e com data de vigência, e de mostrar a etiqueta "simulado" (já prevista no protótipo).
3. **No Simples, a alíquota efetiva vem do PGDAS-D.** O motor recebe `pIBSSN` e `pCBSSN` prontos. Sem o PGDAS-D, o Conforma confere atividade, classificação e conta, mas não a alíquota. A conferência de alíquota fica com a feature 012 (DAS × híbrido).
4. **O motor do Simples tem dois jeitos de recusar um item.** Erro de entrada vem em `erros` (VSN-003, VSN-047…). Atividade inexistente vem como `NAO_CALCULADO` com `motivoEstado` (CATIVSN_DESCONHECIDO) e lista de erros vazia. O adaptador precisa ler os dois. `valorImpostoSeletivo` é obrigatório mesmo quando é zero, e CRT 4 (MEI) é recusado inteiro com HTTP 422 (VSN-019).
5. **O `docs/exemplos.md` do Simples 1.0.2 é cópia do regime geral.** O contrato de entrada saiu do código (`OperacaoSimplesInput`, `ItemSimplesInput`) e dos testes. Vale avisar a Receita por issue.
6. **O motor não confere a assinatura do XML.** A validação de leiaute aceita uma nota com assinatura inválida, como as sintéticas. Isso atinge o risco "XML falso por e-mail": a quarentena da feature 003 precisa verificar a assinatura digital, com o certificado que vem no próprio XML. A consulta da chave na SEFAZ fica para a Fase 2, junto com o A1.
7. **A NFS-e precisa de duas conferências que a NF-e não tem:** indicador de operação × NBS e local de incidência do IBS. A observabilidade não faz nenhuma das duas, então o adaptador chama também `/nfse/indicador-operacao/validate` e `/nfse/local-operacao`. O catálogo de causas da spec 004 ganha "Indicador de operação incompatível" e "Local de incidência diferente".
8. **NFS-e do Simples não é coberta.** O motor do Simples 1.0.2 só aceita NF-e e NFC-e (`tpDoc` 55 e 65). Prestador optante (`opSimpNac` 2, 3 ou 4) vai para "conferir à mão" até a Receita ampliar o motor.
9. **Nota anterior a 2026** (REG-028, tipo de documento fora de vigência) é "fora da reforma", não pendência.
10. **Ficaram de fora deste harness:** imposto seletivo, crédito presumido, diferimento e devolução (`gDif`, `gDevTrib`), monofásico e `gTribRegular` na NF-e. Na NFS-e ficaram de fora: o `cTribNac` na validação do indicador, as situações de locação (9903) e salão parceiro, os locais de incidência 5 a 7 (evento, imóvel e trecho), que hoje vão para conferência manual, e as compras governamentais (o leitor envia `gCompraGov`, mas não houve nota de teste). O motor calcula todos. A spec 004 precisa listar quais entram no MVP.

## Notas para a spec 002 (motores no Railway)

- Imagem em dois estágios: compilar com JDK 25 e Maven, rodar com JRE 25. O `calculadora-pro.db` é gerado no build (`flyway:migrate`) e vai dentro da imagem, só leitura. A imagem leva a versão da tag e o commit no rótulo.
- Memória: reservar 1 GB por motor (`-Xmx768m` a `-Xmx1g`). O healthcheck precisa de pelo menos 15 s de carência por causa da subida.
- Portas: a de gestão é configurável (`-Dmanagement.server.port`). Nesta máquina a 9101 estava ocupada pelo Zebra Browser Print da impressora de etiquetas, por isso a 9111.
- `--enable-native-access=ALL-UNNAMED` evita o aviso do driver do SQLite no Java 25.
- Os testes rodam no CI em Linux. No Windows desta máquina, 137 testes com Mockito falharam porque o "í" do caminho do usuário quebra o auto-anexo do agente. Não era erro de cálculo. Resolvido carregando o Mockito como `-javaagent` pelo caminho curto (`CLNICA~1`).

## Como repetir

```bash
export JAVA_HOME="$PWD/ferramentas/jdk/jdk-25.0.5.1+2"; export PATH="$JAVA_HOME/bin:$PATH"
# motores (a partir da raiz de cada fonte)
(cd fontes/regime-regular && java -Xmx1g --enable-native-access=ALL-UNNAMED -Dspring.profiles.active=offline -Dmanagement.server.port=9111 -jar target/api-regime-geral.jar)
(cd fontes/simples-nacional && java -Xmx1g --enable-native-access=ALL-UNNAMED -Dspring.profiles.active=offline -jar target/api-simples-nacional.jar)
# notas sintéticas e conferência
python -I harness/gerar_sinteticas.py --carga 1000
python -I harness/conferir.py amostras/sinteticas
python -I harness/conferir.py amostras/oficiais
python -I harness/conferir.py amostras/carga --threads 8
python -I harness/conferir.py amostras/carga-nfse --threads 8
```

## Lote real (pendente)

Fica pronto para rodar assim que houver autorização do dono dos dados:

1. Os XMLs vão para `amostras/reais/`, que fica fora do git e é apagada no fim.
2. Rodar `python -I harness/conferir.py amostras/reais --threads 8`. A saída traz só contagens, número da nota e causa, sem nome nem CPF.
3. Registrar aqui as causas encontradas e a taxa de notas sem pendência. Esse é o primeiro número real para as entrevistas.

Logs desta rodada: `build-regime-regular-2.log`, `build-simples-nacional.log`, `run-*.log`. Resultado das sintéticas: `amostras/resultado-sinteticas.json`.
