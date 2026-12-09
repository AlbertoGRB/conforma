# Spec: Conforma · Mês do fechamento como padrão das telas

- ID: 021
- Autor (agente): Criador
- Data: 04/12/2026
- Tier: T2
- Status: construída em 04/12/2026, com OK do Alberto (decisões e construção no mesmo dia)
- Branch: mes-do-fechamento
- Tamanho: S, complexidade baixa, sem migração e sem conta nova · depende de: 004, 005, 007

## Problema

Painel, Clientes, Detalhe do cliente e o formulário do Relatório abrem no mês corrente. Nos primeiros
dias do mês, o escritório ainda fecha o mês anterior: as notas que chegam são do mês que acabou, e o
mês corrente quase não tem nota.

O que isso causa hoje:

- Em 04/12/2026 a lista de clientes mostrava "0" e "Sem notas no mês" para um cliente com 6 notas de
  novembro já conferidas. Foi assim que o e2e da carteira quebrou na virada do mês.
- O Painel abre com os números de dezembro quase vazios.
- O Relatório abre em dezembro, com o aviso "competência em andamento", quando o contador quer o
  relatório de novembro para mandar ao cliente.
- Em todas essas telas, a pessoa troca o mês na mão toda vez que entra.

O produto já pensa assim num lugar: a rotina de cliente sem nota (004) só cobra o mês anterior a
partir do dia 6.

## Proposta

Uma regra só, `competenciaPadrao(agora)`, em `features/analise/model/apresentacao.ts`,
no fuso de Brasília:

1. Até o dia 20, o padrão é o mês anterior (o mês do fechamento). Do dia 21 em diante, é o mês
   corrente.
2. O mês pedido na URL (`?competencia=`) vence a regra, como hoje. O seletor de mês continua igual.
3. Durante o fechamento, as telas mostram um selo ao lado do seletor: "Fechamento de novembro" com o
   link "Ver dezembro, em andamento". Assim ninguém pensa que dezembro sumiu.

Onde a regra vale:

| Tela | Hoje | Com a 021 |
|---|---|---|
| Painel | mês corrente | mês da regra |
| Clientes | mês corrente | mês da regra |
| Detalhe do cliente | mês corrente | mês da regra |
| Relatório (formulário) | mês corrente, pelo relógio do navegador | mês da regra, no fuso de Brasília |
| Pendências e Notas | todos os meses | sem mudança |
| Resumo da manhã | pendências abertas, sem mês | sem mudança |
| Rotinas do pg_cron | regras próprias (ex.: dia 6) | sem mudança |

Achado no caminho: o formulário do Relatório calcula o mês pelo relógio do navegador, e as outras
telas pelo fuso de Brasília. Quem abre na virada do mês, em outro fuso, vê um mês diferente. A 021
passa o Relatório para a mesma regra.

## Decisões do Alberto (04/12/2026)

1. Dia de virada: dia 20, o vencimento do DAS e do PGDAS-D. Até o dia 20, inclusive, as telas abrem
   no mês anterior; do dia 21 em diante, no mês corrente. O dia é o mesmo para todos os escritórios
   (a opção de escolher por escritório ficou de fora).
2. Selo do fechamento: sim. Ao lado do seletor de mês, "Fechamento de novembro" e o link "Ver
   dezembro, em andamento".

## Fora do escopo

- Escolher o mês pelos dados (por exemplo, abrir no corrente quando o anterior não tem nota). Pede
  uma consulta antes de abrir a tela e pisca a tela; o selo com o link resolve o mesmo caso.
- Mudar as rotinas do pg_cron, o resumo da manhã, Pendências e Notas.

## Testes (TDD, vermelhos antes do código)

- `competenciaPadrao`:
  - dia 1 e dia 20 às 23:59 de Brasília dão o mês anterior;
  - dia 21 à 00:00 de Brasília dá o mês corrente;
  - janeiro, durante o fechamento, dá dezembro do ano anterior;
  - 31/12 às 22h de Brasília (01/01 às 01h UTC) ainda é dezembro, fora do fechamento.
- Telas (com `agora` injetado):
  - Painel, Clientes, Detalhe e Relatório abrem no mês da regra;
  - a URL vence a regra;
  - o selo aparece só durante o fechamento, e o link troca para o mês corrente.
- E2e: o teste da carteira já pede o mês das notas; os outros e2e passam a não depender do dia em
  que rodam.

## Estimativa

S, complexidade baixa, uma frente só. Sem migração, sem rota nova e sem conta.
