# Spec — Conforma · Telas da carteira

- ID: 005
- Autor (agente): Criador
- Data: 25/11/2026
- Tier: T2
- Status: aprovada nos Portões 1 e 2 em 25/11/2026; as decisões sem resposta na tabela ficam como a recomendação
- Branch: feat-telas-carteira   ·   Worktree: worktrees/conforma/feat-telas-carteira
- Tamanho: L · complexidade média · paraleliza por dentro (camada de dados e regras de apresentação primeiro; depois painel ∥ clientes ∥ pendências ∥ busca) · depende de: 004 (contrato, passo 0 na `main`), 001, 003 e 008 · libera: o piloto com um contador (junto da 004, da 006 e da 007) e deixa pronta a camada de dados que a 006 e a 007 reaproveitam

## Fase 0 — Kickoff

### Contexto

Depois da 004, o Conforma sabe quais notas estão certas, quais têm pendência e por quê. Falta o escritório ver isso. A 005 entrega as telas em que a analista passa o dia:

- **Painel da carteira:** a saúde do mês em dez segundos.
- **Clientes e Cliente:** o placar de cada empresa, as notas dela e a configuração do Simples.
- **Pendências por causa:** a fila de trabalho, em que "1 ajuste resolve 6 notas".
- **Busca (Ctrl+K) e atalhos:** achar e agir sem navegar.

O protótipo navegável já foi aprovado pelo Alberto (spec 000). A 005 o leva para código, com uma diferença de método: **a tela só mostra o que o contrato da 004 entrega.** O protótipo tinha colunas e cartões que a 004 não fornece; eles aparecem na tabela de cortes mais abaixo, e o que não é possível cortar vira pedido de mudança no contrato (decisões).

A regra de produto que a 004 impôs vale aqui em dobro: **uma nota que não foi conferida nunca aparece como certa.** Na tela isso quer dizer: "não apurado" nunca é verde, conformidade sem nota conferida nunca é "0%" nem "100%", e valor que não foi calculado nunca vira "R$ 0,00".

### O que foi medido, e o que ainda falta medir

| Número | De onde vem | Reproduzir |
|---|---|---|
| A 004 congela 20 entradas em `ROTAS_V1_ANALISE`; a 005 usa 19 (só a `analiseDaNota` é da 006), sem rota nova | contrato da 004 | contar as entradas do objeto `ROTAS_V1_ANALISE` na seção "Contratos congelados" da 004 |
| Limite de leitura: 300 por minuto por pessoa; escrita: 60 por minuto; reanálise: 6 por hora por escritório; busca de nota: 60 por minuto | `apps/web/server/limites.ts` e a 004 | abrir o arquivo |
| Maior plano: 150 CNPJs (Carteira) | spec 008 | tabela de planos |
| Contraste dos pares de cor do `globals.css`: erro sobre fundo de erro 6,28; atenção 6,13; informação 9,46; sucesso 5,74; texto fraco sobre branco 5,78; primária sobre branco 9,40 | cálculo da razão de luminância (WCAG) sobre os tokens | script no passo 1 do plano, que fica como teste (`contraste.test.ts`) |
| **A cor das barras do protótipo (#9DBFC6) sobre branco dá 1,96, abaixo do mínimo de 3 para elementos gráficos** | mesmo cálculo | idem. É o único ponto em que a spec pede mudança no visual aprovado (decisão 11) |
| **Ainda não medido:** tempo da tela com 150 clientes, 12 meses de dados e o maior cliente (mais de 1.000 notas, 200 causas abertas, uma causa com 2.000 pendências) | depende da 004 na `main` e de dados de teste em volume | teste de volume do passo 11, com fixtures fictícias geradas por script |
| **Ainda não medido:** taxa de "não apurado" na carteira real, que decide se a aba "Para conferir à mão" é um canto ou o centro da tela | depende do lote real (decisão 10 da 004) | consultas do piloto, guardadas fora do repositório público da 004, no piloto |

Nenhum número de carteira de escritório real é afirmado aqui, e os números do protótipo (clientes, notas, percentuais, reais) são fictícios: nenhum entra como dado de teste. As fixtures desta spec usam nomes inventados e domínios `.test`.

### Perguntas e respostas

1. **Qual é a página inicial depois do login?**
   - O Painel, em `/painel`. Hoje o login e o logo do menu levam a `/clientes`, e o item "Painel" do menu aparece como "em breve".
   - Se o Alberto preferir manter `/clientes`, é uma linha (decisão 1).
2. **Como a lista de clientes junta o cadastro (001) com o placar (004) sem rota nova?**
   - O navegador carrega a carteira inteira de uma vez: `GET /clientes` (cadastro) e `GET /analise/clientes` (placar), as duas em páginas de 100, e junta pelo `clienteId`.
   - O maior plano tem 150 CNPJs, então são 2 páginas de cada. Filtro, busca, chips e ordem rodam no navegador sobre esse conjunto.
   - Teto de 5 páginas por rota (500 clientes). Se algum dia o plano passar de 150, a junção vai para o servidor (decisão 13).
   - Cliente que não aparece no placar é "sem dados do mês", nunca "conforme".
3. **Os atalhos de uma letra do protótipo (R, A, setas) ferem a acessibilidade?**
   - Letra solta, ativa na página toda, fere o critério de atalhos de caractere (WCAG 2.1.4, nível A): pessoa que usa voz ou teclado adaptado digita uma letra sem querer.
   - A resposta: as letras só valem **quando o foco está dentro da lista de causas**, nunca num campo de texto, e tudo o que elas fazem também é um botão com nome. Só o `Ctrl+K` (e `Cmd+K`) é global, porque tem tecla modificadora.
4. **A busca por chave de acesso pode ir parar na URL, no histórico ou no log?**
   - Não. A busca é um diálogo (sem página própria, sem `?q=`), a chave vai por `POST /notas/buscar` com a chave no corpo, o campo é limpo ao fechar e a chave nunca entra em chave de cache, em mensagem para leitor de tela nem em `console`.
   - A mesma regra vale para a busca de cliente: razão social de MEI é nome de pessoa. Por isso o `q` **sai da URL** na lista de clientes (hoje está lá, vindo da 001): fica em estado do componente (decisão 9).
5. **Marcar uma causa como resolvida espera o servidor?**
   - Não. A 000 diz "marcar como resolvido é instantâneo". A causa sai da lista na hora (atualização otimista), aparece o aviso "6 notas marcadas como resolvidas" com **Desfazer**, e, se o servidor recusar, a causa volta e a pessoa lê o motivo.
   - "Desfazer" chama `reabrirCausa`. Não existe estado local novo.

### Opções consideradas

| Decisão | Opção | Ganha | Perde | Escolha |
|---|---|---|---|---|
| Junção cadastro × placar | A. Rota nova no servidor que devolve cliente com placar | Uma chamada, paginação de verdade | Muda o contrato da 004 e abre rota nova | |
| | B. Carregar tudo e juntar no navegador, com teto | Nenhuma rota nova; chips e ordenação com contagem real | 4 chamadas na abertura; não escala além de 500 clientes | **B** |
| Busca | A. Página `/busca?q=` | Link compartilhável | Texto digitado e chave na URL, no histórico e no log do proxy | |
| | B. Diálogo modal sobre a página atual, sem URL | Nada digitado sai da memória da página | Sem link para uma busca | **B** |
| Atalhos | A. Letras globais, como no protótipo | Mais rápido | Fere o critério 2.1.4 e dispara dentro de campo | |
| | B. Letras só com o foco na lista; `Ctrl+K` global; tudo também por botão | Acessível e rápido para quem usa a fila | Quem espera "R" em qualquer lugar precisa focar a lista | **B** |
| Baixa de causa | A. Esperar a resposta | Simples | A fila "pesa" a cada clique; contra o princípio 4 | |
| | B. Atualização otimista com desfazer | Instantâneo | Precisa de reversão e de foco bem tratado | **B** |
| Gráfico "conformidade mês a mês" | A. Seis chamadas ao `resumo`, uma por competência | Nenhuma mudança na 004 | Seis chamadas a mais na abertura | **A** |
| | B. Pedir rota de série à 004 | Uma chamada | Muda o contrato congelado | Pedido P5, opcional |

### Tech sugerida

Nenhuma dependência nova. A pilha já está fixada nas specs 001 a 003 e 008: Next 16.4.6 (App Router), React 19.3.0, TanStack Query ^5.108.4, Zod 4, Tailwind, Vitest, `vitest-axe`, Playwright e o `axe-core` que já está em `apps/web`.

Conferido no Context7 (TanStack Query, 25/11/2026) para a baixa otimista: no v5 recente, `onMutate` recebe `(variáveis, contexto)` e o cliente de consultas vem em `contexto.client`; o que `onMutate` devolve chega ao `onError` como `onMutateResult`; `onSettled` invalida. É esse o desenho da baixa de causa. A persistência do cache (`persistQueryClient`) fica **proibida** nesta feature (ver LGPD).

O diálogo de busca e os de confirmação usam o `<dialog>` nativo com `showModal()`: o navegador cuida de prender o foco, de tornar o fundo inerte e de fechar com Esc. Não entra biblioteca de modal.

### Riscos

| Risco | Efeito | Resposta |
|---|---|---|
| Tela mostrar "conforme", "100%" ou "R$ 0,00" onde a 004 não apurou | Quebra a regra central do produto e a confiança do contador | Funções puras de apresentação com teste por caso: `conformidadeBp` nulo vira "—"; o formato **trunca** (9.999 pontos-base é "99,9%", nunca "100%"); `valorEmJogo2027` nulo vira "Ainda não calculado"; "não apurado" tem selo próprio, que não é verde |
| Cliente sem linha no placar parecer limpo | Cliente com problema some | Cliente sem placar é "sem dados do mês", em cinza, com texto |
| O corte de colunas do protótipo decepcionar | A tela parece menos que o protótipo | Tabela de cortes explícita, aprovada no Portão 1; pedidos P1 a P5 para o que vale a pena trazer |
| Lista de notas de uma causa sem número de nota (P1) | "Ver as 6 notas" não diz quais são | P1 é o único pedido que bloqueia a fatia de pendências; até lá a linha mostra item, campo, valores e "Abrir a nota" |
| Muitas chamadas na abertura (painel: cerca de 14) | Estoura o limite de 300 por minuto se a pessoa navegar rápido | Orçamento de chamadas escrito e testado (critério 17); `staleTime` de 60 s; consultas compartilhadas entre as telas |
| Foco perdido quando a causa some da lista | Pessoa de teclado ou leitor de tela fica sem rumo | O foco vai para a próxima causa (ou para o título da lista) e o aviso é lido por `role="status"` |
| Atalho de teclado disparando dentro de um campo | Baixa de causa sem querer | Letras só com o foco na lista; ignoram campo, `select`, `textarea` e `contenteditable`; toda ação baixada tem Desfazer |
| `Ctrl+K` colide com o navegador (Firefox foca a barra de busca) | O atalho não abre a busca | `preventDefault` na tecla; botão "Buscar" sempre visível; teste e2e nos dois navegadores do CI |
| Dado pessoal em URL, `localStorage`, cache persistido ou `console` | Infração da LGPD | Regras e testes da seção de segurança; lint proíbe `console` e `@supabase/*` nas pastas novas |
| Conta suspensa: botão que falha com mensagem confusa | Pessoa acha que perdeu a baixa | Botões desabilitados com a razão escrita na tela, e o erro 422 `CONTA_SUSPENSA` também tem texto próprio |
| 006 e 007 duplicarem a camada de dados | Dois clientes da mesma API | A 005 entrega `features/analise` no primeiro PR; 006 e 007 só importam pelo índice (decisão 10) |
| Pontes para telas que ainda não existem | Link leva a 404 no piloto | `pontes.ts` tem um interruptor por ponte, ligado no último passo, depois que 006 e 007 estão na `main`; antes disso o link vira texto "em breve" |

### Segurança e LGPD

- **Que dado a 005 toca:** só o que a 004 já devolve: nome e CNPJ de cliente (pessoa jurídica, mas razão social de MEI é nome de pessoa), número e data da nota, valores, `chaveMascarada`, textos prontos de pendência e totais. **Nenhuma resposta da 004 traz CPF, nome de pessoa física ou trecho de XML.** A tela não pede nada além disso.
- **Ela não lê `Pendencia.dados`.** A tela usa `descricao`, `declarado`, `motor`, `unidade`, `item`, `campo` e `situacao`. O campo `dados` fica para a 006 (aviso e marcadores). Menos campo lido é menos dado em memória.
- **Nada de dado pessoal em URL.** A URL leva só `uuid` (cliente, responsável), códigos do catálogo, competência (`2026-11`), severidade, ordem, página e aba. Texto digitado (busca, número de nota, nome de cliente) e chave de acesso ficam em estado de componente.
- **Chave de acesso.** Só sai do navegador no corpo do `POST /notas/buscar`. Nunca entra em `queryKey`, em URL, em `aria-live`, em `console`, em atributo `title` nem em `localStorage`. O resultado traz `chaveMascarada` (os 6 últimos dígitos), e a tela nunca tenta reconstruir a chave. A busca por chave usa `useMutation`, não `useQuery`, para a chave não virar chave de cache.
- **Armazenamento do navegador.** Nenhum dado fiscal em `localStorage`, `sessionStorage`, `IndexedDB` ou cache persistido. Só preferência de tela (por exemplo, "esconder a ajuda dos atalhos"), sem dado do escritório.
- **Sessão.** Cookie HTTP-only, renovado pelo `proxy.ts`. O navegador não vê token, e a única porta é `/api/v1/` (o `chamarApi` já recusa outro prefixo).
- **Log do navegador.** Proibido `console.*` nas pastas novas (regra de lint) e nenhuma telemetria de terceiros com dado do escritório. Mensagem de erro para a pessoa leva só o texto do envelope e o `idRequisicao`.
- **CPF mascarado por padrão.** A 005 não mostra CPF em lugar nenhum. A sonda de teste (CPF e nome fictícios injetados na resposta simulada, em campos que a API não deveria mandar) garante que, se algum dia um CPF aparecer na resposta, a tela não o imprime: só renderiza campos da lista acima.
- **Texto vindo da API é texto.** `descricao`, `exemplo` e nomes são renderizados como texto pelo React; `dangerouslySetInnerHTML` é proibido nas pastas novas (lint e teste).
- **Exportar planilha** fica fora (decisão 12): exportar leva nome de cliente e valor para fora do controle da tela.
- **Base legal e retenção:** as da 000 e da 004; a 005 não guarda nada.

## Fase 1 — Spec  ⏳ [PORTÃO 1: Alberto aprova]

### Objetivo

Que a analista e a dona vejam a carteira do mês, resolvam as pendências por causa com um clique (e desfaçam), achem qualquer nota ou cliente pelo teclado e informem o Simples do cliente, tudo sobre o contrato da 004, sem nunca mostrar como certo o que não foi conferido.

### Escopo (dentro)

1. **Painel** em `/painel`.
2. **Clientes** em `/clientes`: lista com placar, chips por situação e filtros.
3. **Cliente** em `/clientes/[id]`: abas Visão geral, Pendências, Notas e Simples, que se somam às que a 001 e a 003 já entregaram.
4. **Pendências** em `/pendencias`: por causa e por nota; abas Causas abertas, Já resolvidas, Ignoradas, Para conferir à mão e Notas faltando.
5. **Baixar, ignorar e reabrir:** uma pendência ou uma causa inteira; ignorar com motivo da lista fechada, sem texto livre; desfazer.
6. **Busca universal** (Ctrl+K), com chave de acesso por `POST`.
7. **Atalhos de teclado** e a janela "Atalhos de teclado".
8. **Informar o Simples do cliente:** atividade e alíquota efetiva por competência, e o botão "Conferir de novo".
9. **Menu lateral:** "Painel" e "Pendências" deixam de ser "em breve"; a contagem de pendências abertas aparece no item.
10. **Camada de dados da 004** (`features/analise`): cliente da API, chaves de consulta, hooks e regras de apresentação, para as telas da 005 e para a 006 e a 007 reaproveitarem.
11. **Pontes** para o detalhe da nota e o aviso (006) e para o relatório (007), sem especificar essas telas.
12. **Estados** de cada tela: carregando, vazio, erro, "não apurado", conta suspensa e papel `leitura`.
13. **Acessibilidade:** foco, leitor de tela, contraste e axe em toda tela nova.

### Não-escopo (fora)

- Detalhe da nota (declarado × motor, memória de cálculo, DANFSe) e aviso ao cliente: 006. A 005 só **leva** até lá.
- Relatório em PDF: 007. A 005 só leva até lá.
- Resumo da manhã e alertas (013), "A Receita mudou a regra" e o bloco "Motor oficial em uso" (018), prévia 2027 por cliente (014), regras do cliente e sugestão da IA (015).
- Exportar planilha (decisão 12), meta de conformidade do escritório (decisão 2).
- Alíquota efetiva do Simples calculada a partir do PGDAS-D (012): aqui a pessoa só **informa**.
- Qualquer rota nova, migração ou função de banco. Se aparecer a necessidade, a frente para e pede (pedidos P1 a P5).
- Mudar o contrato da 004. Tudo o que falta está em "Decisões para o Alberto" como pedido.
- Importar notas, quarentena, link de envio, e-mail de entrada: 003 (a 005 só linka).

### Telas

Convenções de todas as telas:

- **Valores:** `R$ 1.234,56`, vindos como texto decimal da API e formatados sem passar por `number`. Datas: `dd/MM/yyyy`. Competência: "novembro de 2026".
- **Papel `leitura`:** vê tudo; os botões de escrever **não são renderizados**, e uma linha diz "O seu acesso é só de leitura." (mesmo padrão da 001).
- **Conta suspensa** (`conta.somenteLeitura` da 008): os botões de escrever aparecem **desabilitados** com a razão escrita ao lado ("A conta está só para leitura. Veja o motivo em Configurações, na aba Plano."), e a faixa da 008 continua no topo. Se o servidor responder 422 `CONTA_SUSPENSA` mesmo assim (conta caiu depois de a tela abrir), o texto é o de `mensagemParaPessoa`.
- **Cada consulta** tem os quatro estados da 001: `Carregando` (`role="status"`), `EstadoErro` (`role="alert"`, com "Tentar de novo"), `EstadoVazio` e o conteúdo.

#### 1. Painel (`/painel`)

| Bloco | O que mostra | Vem de |
|---|---|---|
| Cabeçalho | Título, seletor "Período" (últimos 12 meses; padrão: o mês atual em São Paulo), botão "Buscar" com `Ctrl K`, "Relatórios" (ponte 007), "Importar notas" | calendário local; `PONTES` |
| Avisos (até 4, só os que valem) | "N notas bloqueiam, em M clientes" → `/pendencias?severidade=bloqueia`; "N notas faltando" → `/pendencias?aba=faltando`; "N notas para conferir à mão" → `/pendencias?aba=a-conferir`; "N notas esperam a conferência" (e atualiza a cada 15 s enquanto houver) | `resumo`: `porSeveridade.bloqueia.abertas`, `notasFaltando`, `naoApuradas`, `semAnalise`; o "M clientes" vem do placar da carteira completa (contagem dos que têm `bloqueia.abertas` maior que zero) |
| Quatro números | **Notas conferidas** (`notasConferidas`, e "N a mais/a menos que no mês anterior" a partir de um segundo `resumo`); **Conformidade** (`conformidadeBp`); **Pendências abertas** (`abertas`, que conta notas com pelo menos uma pendência aberta, a definição única da 004; com "N bloqueiam · N corrigir · N revisar" de `porSeveridade.*.abertas`); **Valor em jogo** (`valorEmJogo` e, em segunda linha, "Em 2027: R$ X, simulado, projeção parcial" ou "Em 2027: ainda não calculado") | `resumo` (mês do seletor e mês anterior) |
| Conformidade mês a mês | Seis barras, terminando no período escolhido, com o valor escrito em cada uma; mês sem nota conferida é um traço vazio com o texto "sem notas", nunca uma barra de 0% | seis chamadas a `resumo`, uma por competência |
| Causas que mais pesam | As 5 causas abertas com mais notas: gravidade, título, cliente, "1 ajuste resolve N notas"; link "Ver todas as pendências" | `causas` (`ordem=notas`, `porPagina=5`) |
| Clientes que pedem atenção | Os 5 clientes com mais notas abertas: nome, CNPJ, regime, notas conferidas, conformidade e selos de pendência; link "Ver os N clientes" | carteira completa (cadastro e placar, cache compartilhado com a tela Clientes), ordenada no navegador |
| "Como ler estes números" | `<details>` com as definições da 004: conformidade é a da primeira análise e corrigir depois não a melhora; "simulado" quer dizer alíquota de 2027 de referência; fora da reforma e não apurado não entram na conformidade; valor em jogo soma só pendência com valor, e classificação ou leiaute ficam "não mensurados" | texto fixo |

Estados do painel:

| Situação | O que a tela faz |
|---|---|
| Carregando | `Carregando` no lugar dos quatro números; o resto aparece conforme chega, cada bloco com o seu estado |
| Escritório sem cliente | `EstadoVazio` "Ainda não há clientes" com botão "Adicionar cliente" e "Importar notas" |
| Cliente cadastrado, nenhuma nota conferida no período | Conformidade "—" com a frase "Ainda não há notas conferidas em novembro de 2026"; pendências "0" **sem** selo verde; link "Importar notas" |
| `conformidadeBp` nulo | Sempre "—", jamais "0%" |
| `semAnalise` maior que zero | Aviso com `role="status"`; refaz a consulta a cada 15 s e para quando zerar ou a aba do navegador ficar escondida |
| `valorEmJogo2027` nulo (tabela de 2027 vazia, decisão 6 da 004) | "Em 2027: ainda não calculado" com a razão em texto |
| Erro de um bloco | O bloco mostra o erro e o botão "Tentar de novo"; os outros seguem |
| Papel `leitura` ou conta suspensa | Igual: o painel só lê. Nenhum botão de escrita |

#### 2. Clientes (`/clientes`)

Mantém a lista da 001 e acrescenta o placar. Colunas: **Cliente** (nome, CNPJ formatado, nome fantasia), **Enquadramento** (era Regime até 26/11/2026), **Notas conferidas** no período, **Conformidade** (barra e texto), **Pendências** (selos "N bloqueia", "N corrigir", "N revisar", em notas abertas), **Responsável**.

| Parte | O que mostra | Vem de |
|---|---|---|
| Seletor "Período" | O mesmo do painel | calendário local |
| Chips de situação | **Todos**, **Com bloqueio**, **Com pendência**, **Para conferir à mão**, **Conformes**, **Sem notas no mês**, cada um com a contagem real | calculado no navegador sobre a carteira inteira (`grupoDoCliente`) |
| Filtros | Busca (nome ou CNPJ, só em estado, **fora da URL**), enquadramento (era regime até 26/11/2026), responsável e situação do cadastro (ativo, pausado, arquivado) | `GET /clientes` (cadastro) |
| Tabela | 20 por página, ordenável por conformidade, pendências abertas, valor em jogo e nome | `GET /clientes` e `GET /analise/clientes` (`ordem` só para a abertura; o resto ordena no navegador) |

Regra do grupo (função `grupoDoCliente(placar)`), na ordem:

1. Sem linha de placar: **sem dados** (cinza; "Sem dados deste mês").
2. `notasConferidas`, `naoApuradas` e `semAnalise` todos zero: **sem notas no mês**.
3. `porSeveridade.bloqueia.abertas` maior que zero: **com bloqueio**.
4. `abertas` maior que zero: **com pendência**.
5. `naoApuradas` ou `semAnalise` maior que zero: **para conferir à mão** (inclui "aguardando conferência").
6. Senão: **conforme**.

Um cliente só é "conforme" se nenhuma nota dele ficou sem conferir. Os grupos 1 e 2 não entram na média nem têm barra de conformidade.

Estados: vazio do escritório (como a 001), vazio com filtro ("Nenhum cliente com esses filtros", com "Limpar filtros"), erro com "Tentar de novo". Se a carteira passar do teto de 500 clientes, aviso "Mostrando os 500 primeiros" (nunca esconder em silêncio). Quem é `leitura` não vê "Adicionar cliente" (como hoje).

#### 3. Cliente (`/clientes/[id]`)

Cabeçalho da 001 (nome, CNPJ, enquadramento, UF, responsável), com os botões **Importar notas**, **Avisar o cliente** (ponte 006) e **Relatório do cliente** (ponte 007). Abas, nesta ordem: **Visão geral**, **Pendências**, **Notas**, **Simples** (ver abaixo), **Cadastro**, **Contatos**, **Link de envio** e **Prévia 2027** (em breve; é da 014). A aba inicial é a Visão geral; `?aba=link-de-envio` abre a aba pedida (usado por "Pedir ao cliente").

**Visão geral**

| Bloco | O que mostra | Vem de |
|---|---|---|
| Aviso de nota faltando | A primeira nota faltando aberta do cliente, com "Pedir ao cliente" (abre a aba Link de envio) e "Ignorar…" (motivo da lista) | `faltando` (`clienteId`, `situacao=aberta`) |
| Aviso do Simples | Para cliente do Simples sem atividade, ou sem alíquota da competência: "Falta informar a atividade/a alíquota de novembro para conferir o IBS e a CBS" com botão "Informar" (vai para a aba Simples) | `simplesDoCliente` |
| Quatro números | Os mesmos do painel, para o cliente e o período | `placarDoCliente` |
| Conformidade mês a mês | Seis barras | seis chamadas a `placarDoCliente` |
| Erros que mais se repetem | As 5 causas abertas do cliente com mais notas | `causas` (`clienteId`, `ordem=notas`) |

**Pendências (aba):** a mesma lista de causas da tela Pendências, já filtrada pelo cliente, com os mesmos botões. Vem do componente exportado pela feature `pendencias`.

**Notas (aba):** tabela de notas do cliente no período. Colunas: **Nota** (modelo, número, série), **Emissão**, **Valor total**, **Resultado**, **Pendências abertas** (contagem e pior gravidade) e o link "Abrir a nota" (ponte 006). Filtros: resultado (inclui "aguardando conferência"), modelo, número, "só com pendência aberta". 20 por página. A chave aparece só como `chaveMascarada`, quando aparece.

O **resultado** tem um selo por valor, sempre com texto e ícone (nunca só cor):

| Resultado da API | Selo | Tom |
|---|---|---|
| `conforme` | "Conforme" | sucesso |
| `com_pendencia` | "Com pendência" (e a pior gravidade) | erro, atenção ou informação |
| `nao_apurado` | "Para conferir à mão" | neutro (**nunca** verde) |
| `fora_da_reforma` | "Fora da reforma" | neutro |
| `sem_analise` | "Aguardando conferência" | neutro |
| qualquer um com `simulado = true` | acrescenta o selo "Simulado" | informação |

Colunas que o protótipo tinha e a 004 não entrega (destinatário, CBS e IBS de cada nota) ficam de fora; estão na tabela de cortes.

**Simples (aba)**

Aparece quando o regime do cliente é Simples Nacional ou ainda não foi informado; não aparece para MEI (a 004 não confere MEI).

- Texto de abertura: "O Conforma só confere o IBS e a CBS de uma nota do Simples quando sabe a atividade do cliente e a alíquota efetiva do mês. A alíquota vem do PGDAS-D, que você já tem."
- **Atividade** (`cAtivSN`): campo de dois dígitos com a validação da 004 (`^\d{2}$`) e, quando o pedido P2 for aprovado, uma lista com código e nome. Enquanto não, o campo de dois dígitos tem ajuda em texto.
- **Alíquotas por competência:** tabela com competência, IBS (%) e CBS (%); "Adicionar competência". A pessoa digita com vírgula ("0,9"); a tela envia com ponto, no formato `^\d{1,3}(\.\d{1,6})?$`, no máximo 36 linhas. Não há "remover linha" enquanto o pedido P3 não esclarecer se o `PUT` substitui a lista (a tela sempre envia a lista inteira que carregou).
- **Salvar** chama `PUT /clientes/{id}/simples`. Depois de salvar, aparece "Conferir as notas de novo", com a competência (padrão: a última alterada) e a opção "todas". Ele chama `POST /analise/reanalisar` (`tipo: "cliente"`) e mostra "N notas foram enviadas para conferir". A 004 **não** reanalisa sozinha (a nota fica "para conferir à mão" até lá), então o botão é parte do fluxo, e não enfeite.
- `leitura` vê os valores, sem editar. Conta suspensa desabilita salvar e reanalisar.

Estados do cliente: carregando; `NAO_ENCONTRADO` ("Não achamos esse cliente", como a 001, e vale também para cliente de outro escritório); erro por aba (a aba falha sozinha, o cabeçalho continua).

#### 4. Pendências (`/pendencias`)

Cabeçalho: título, "atualizado às HH:mm" (hora da última leitura, vinda do relógio da consulta), botão "Buscar". Abas como links (`?aba=`):

| Aba | Conteúdo | Vem de |
|---|---|---|
| **Causas abertas** (padrão) | Lista de causas, no modo "Por causa" ou "Por nota" | `causas` (`situacao=aberta`) ou `notas` (`comPendenciaAberta=sim`) |
| **Já resolvidas** | Causas `corrigida`, com "Reabrir" | `causas` (`situacao=corrigida`) |
| **Ignoradas** | Causas `ignorada`, com o motivo e "Reabrir" | `causas` (`situacao=ignorada`) |
| **Para conferir à mão** | Notas `nao_apurado`, com a explicação de cada motivo (do catálogo) | `notas` (`resultado=nao_apurado`) e `catalogo` |
| **Notas faltando** | Avisos de numeração e de cliente sem nota | `faltando` |

**Filtros (aba Causas abertas, modo "Por causa"):** chips de gravidade (**Todas**, **Bloqueia**, **Corrigir**, **Revisar**) com a contagem de notas vinda de `resumo.porSeveridade.*.abertas`; "Só as minhas" (interruptor, `responsavelId=eu`); tipo de pendência (lista do catálogo); cliente; período; "Simuladas" (todas, só simuladas, sem simuladas); ordem (gravidade, valor em jogo, mais notas, mais recentes). No modo "Por nota" valem cliente, período, modelo e número da nota; gravidade vira coluna, porque a 004 não filtra nota por gravidade.

**A causa (cartão).** Cada causa é um item da lista, com:

- selo de gravidade e, se houver, "Simulado";
- título (`exemplo.titulo`), cliente (link para o cliente) e "1 ajuste resolve N notas" (`notasAbertas`; para gravidade "revisar", "N notas para conferir");
- "O que está errado" (`exemplo.oQueEstaErrado`), "O que isso causa" (`exemplo.impacto`) e "Como corrigir" (`exemplo.orientacao`);
- valor em jogo (`valorEmJogo`; sem valor: "Sem valor calculado") e, se existir, "Em 2027: R$ X, simulado";
- datas da primeira e da última emissão;
- botões **Marcar como resolvida**, **Ignorar…**, **Avisar o cliente** (ponte 006; não aparece na gravidade "revisar"), **Ver as N notas**.

**As notas da causa (expansão).** "Ver as N notas" abre a lista paginada (20 por vez) de `pendenciasDaCausa`. Cada linha mostra a nota (número e modelo, quando o pedido P1 estiver na 004; até lá, "Nota" com o item e o campo), o que foi declarado e o que o motor calculou (formatados pela `unidade`), a situação, e os botões **Marcar como corrigida**, **Ignorar…**, **Reabrir** (conforme a situação) e **Abrir a nota** (ponte 006).

**Ignorar.** Abre um diálogo com a pergunta "Por que ignorar?" e quatro opções (grupo de rádios com legenda), **sem campo de texto**:

| Valor | Texto na tela |
|---|---|
| `nao_se_aplica` | Não se aplica a este cliente |
| `risco_aceito` | O escritório aceita este risco |
| `erro_do_conforma` | O Conforma errou nesta conferência |
| `outro` | Outro motivo |

O diálogo diz quantas notas serão ignoradas, que "ignorar não é corrigir" e que o motivo fica registrado. Confirmar chama `ignorarCausa` ou `ignorarPendencia`.

**Resolver, desfazer e reabrir.**

- **Marcar como resolvida** tira a causa da lista na hora e mostra "6 notas da Distribuidora X marcadas como resolvidas. O Conforma confere de novo quando chegarem as próximas notas." com **Desfazer**. O aviso fica até a pessoa fechar ou fazer outra ação (não some sozinho: critério 2.2.1).
- **Desfazer** chama `reabrirCausa` e devolve a causa.
- Erros da baixa: a causa volta à lista e o motivo aparece em texto. `JA_BAIXADA` ("Esta causa já estava baixada. Atualizamos a lista.") conta como sucesso silencioso e refaz a consulta.
- **Reabrir** (abas Já resolvidas e Ignoradas) chama `reabrirCausa` ou `reabrirPendencia`.

**Para conferir à mão.** Tabela de notas (nota, cliente, emissão, valor, selos) com link "Abrir a nota" (006, onde está o motivo exato). No topo, um `<details>` "O que cada motivo quer dizer", com `titulo` e `oQueFazer` do catálogo da 004. Para o motivo de Simples, a 006 leva o contador à aba Simples do cliente. Agrupar por motivo nesta lista depende do pedido P4.

**Notas faltando.** Uma linha por aviso:

- numeração: "Falta a NF-e número 18.201 de Cliente X" ou "Faltam as notas 18.201 a 18.204". Intervalo muito grande (aviso sem lista de números, da 004) diz "Muitos números sem nota; pode ser troca de série";
- cliente sem nota: "Não chegou nenhuma nota de outubro de 2026".
- botões **Pedir ao cliente** (abre o Link de envio do cliente) e **Ignorar…**, com os motivos `inutilizada` ("Foi inutilizada"), `nao_emitida` ("Nunca foi emitida") e `outro`. Chips de situação: abertas, chegaram, ignoradas.

Estados da tela Pendências:

| Situação | O que a tela faz |
|---|---|
| Carregando | `Carregando` na lista; as abas já aparecem |
| Nenhuma causa aberta, mas há notas conferidas | `EstadoVazio` "Nenhuma pendência aberta" **só** se `abertas` e `naoApuradas` e `semAnalise` forem zero; senão a frase muda para "Nenhuma pendência aberta, mas N notas esperam conferência ou conferência à mão", com o link para a aba certa |
| Nenhuma nota conferida | "Ainda não há nada conferido." com "Importar notas" (nunca "tudo certo") |
| Filtro sem resultado | "Nenhuma causa com esses filtros" e "Limpar filtros" |
| Erro | `EstadoErro` com "Tentar de novo"; baixa que falha mantém a lista e mostra o motivo |
| `leitura` | Sem botões de baixar, ignorar e reabrir; "Avisar o cliente" e "Ver as notas" continuam |
| Conta suspensa | Botões de escrita desabilitados com a razão em texto |

#### 5. Busca (Ctrl+K)

Diálogo global, aberto por `Ctrl+K` (`Cmd+K` no Mac) ou pelo botão "Buscar" do cabeçalho de cada tela.

| Grupo | Quando aparece | Vem de |
|---|---|---|
| **Clientes** | Texto com pelo menos 2 caracteres; até 5 resultados (nome ou CNPJ) | `GET /clientes?q=&porPagina=5` |
| **Notas** | Texto só com dígitos, pontos e traços de 1 a 9 dígitos (o número da nota); até 5 | `GET /notas?numero=&porPagina=5` |
| **Nota (por chave)** | Texto que, sem espaços, pontos e traços, tem **44 ou 50 dígitos** | `POST /notas/buscar` (chave no corpo) |
| **Ações** | Atalhos fixos que casam com o texto: "Importar notas", "Ver as pendências", "Ver os clientes"; e, com um cliente em destaque, "Ver as pendências de X" (`/pendencias?clienteId=`) | lista fixa |

Comportamento:

- Digitar espera 250 ms antes de consultar e cancela a consulta anterior (`AbortSignal`).
- Colar uma chave (44 ou 50 dígitos, com ou sem espaços) consulta na hora. Com 43 dígitos a tela diz "A chave tem 43 dígitos; faltam 1." Texto que parece chave mas tem letra é tratado como busca comum.
- **Nota achada por chave:** "Nota encontrada: NF-e 18.204, de Cliente X" (número, modelo, cliente; **sem a chave**). Enter abre a nota (ponte 006).
- **Nota não achada por chave:** a mesma frase para qualquer motivo ("Nenhuma nota com essa chave neste escritório"), sem distinguir "não existe" de "é de outro escritório".
- Resultado de nota mostra o selo de gravidade (`piorSeveridade`) ou "Conforme"/"Para conferir à mão", como na tela Notas.
- Setas movem o destaque; Enter abre; Esc fecha e devolve o foco a quem abriu; fechar limpa o campo.
- Erros: `LIMITE` ("Muitas buscas seguidas. Espere um instante."), erro de rede ("Não conseguimos buscar agora."), sem resultado ("Nada encontrado para o que você digitou." sem repetir o texto, para não ecoar uma chave).
- Papel `leitura` e conta suspensa: a busca funciona igual (só lê).

### Atalhos de teclado

| Atalho | Onde vale | O que faz |
|---|---|---|
| `Ctrl+K` / `Cmd+K` | Em qualquer tela da área logada, mesmo dentro de campo | Abre a busca (se já aberta, só devolve o foco ao campo) |
| `?` (`Shift+/`) | Fora de campo de texto | Abre a janela "Atalhos de teclado" |
| `↑` e `↓` | Com o foco em uma causa da lista | Foco na causa anterior ou seguinte |
| `Enter` | Com o foco em uma causa | Abre ou fecha "Ver as notas" |
| `R` | Com o foco em uma causa aberta | Marcar como resolvida |
| `R` | Com o foco em uma causa nas abas Já resolvidas ou Ignoradas | Reabrir |
| `I` | Com o foco em uma causa aberta | Abre o diálogo "Por que ignorar?" |
| `A` | Com o foco em uma causa de gravidade "bloqueia" ou "corrigir" | Vai para "Avisar o cliente" (ponte 006) |
| `Esc` | Dentro de qualquer diálogo | Fecha e devolve o foco |

Regras: nenhuma letra age dentro de `input`, `textarea`, `select` ou `contenteditable`; `R` e `I` não fazem nada para papel `leitura` nem com conta suspensa (e a janela de atalhos esconde essas linhas); toda ação por tecla existe como botão com nome; a faixa de ajuda com as setas e letras aparece sob o título da lista, com a opção de esconder.

### Pontes para a 006 e a 007

A 005 **liga** as telas; não as especifica. Os caminhos ficam em um arquivo só (`features/analise/model/pontes.ts`) e levam apenas `uuid` e competência, nunca texto digitado.

| Ponte | Caminho proposto | Quem entrega | Onde a 005 usa |
|---|---|---|---|
| Detalhe da nota | `/notas/{notaId}` | 006 | "Abrir a nota" em Notas, Para conferir à mão, causa expandida e busca |
| Avisar o cliente | `/clientes/{clienteId}/avisar` | 006 | botão do cliente, "Avisar o cliente" da causa, tecla `A` |
| Relatório do cliente | `/relatorios?clienteId={clienteId}&competencia=2026-11` | 007 | botão do cliente |
| Relatórios | `/relatorios?competencia=2026-11` | 007 | botão do painel (a 007 não tem relatório da carteira no MVP; a ponte abre o histórico e o formulário) |
| Importar notas | `/importar` | 003 | painel, cliente, estados vazios |
| Link de envio do cliente | `/clientes/{clienteId}?aba=link-de-envio` | 003 (a aba já existe) | "Pedir ao cliente" |

Os caminhos das quatro primeiras linhas são **propostos** pela 005; a 006 e a 007 os confirmam ou trocam nas suas specs, e a troca é só neste arquivo. Cada ponte tem um interruptor (`ativa: boolean`); desligada, o link vira texto "em breve" com `aria-disabled`. Os interruptores são ligados no último passo do plano, depois que a 006 e a 007 estão na `main`.

### Cortes em relação ao protótipo (o que a 004 não entrega)

| No protótipo | O que a 005 faz | Por quê |
|---|---|---|
| "Meta do escritório: 98%" (painel e cliente) | Fora | Não existe meta no contrato nem tela para configurá-la (decisão 2) |
| "Onde estão os erros" (barras por tipo de pendência) | Troca por "Causas que mais pesam" | O placar não traz contagem por código; as causas trazem (pedido P6 opcional se quiserem o gráfico) |
| "Motor oficial em uso" e "o que mudou" | Fora | É da 018, e o painel não recebe a versão do motor |
| "Últimos lotes" | Fora; o painel linka "Importar notas" | O índice da feature de importar não exporta a lista de lotes, e o progresso já mora em `/importar` |
| "Resumo da manhã enviado" | Fora | É da 013 |
| Coluna "Documentos" e "Última análise" na lista de clientes | Fora | `ResumoDoCliente` não traz |
| "Notas no mês" | Vira "Notas conferidas" | É o que `Placar` mede; somar com não apurado pode contar nota duas vezes |
| Destinatário, CBS e IBS na lista de notas | Fora | `NotaAnalisada` não traz (e o destinatário é dado de terceiro) |
| "CBS e IBS destacados R$ …" no cliente | Fora | Não está no placar |
| "Rejeição provável", "Centavos" como impacto | Troca por gravidade, `impacto` e valor em jogo | O contrato diz o que a 004 mede |
| Responsável escrito em cada causa | Fora; o filtro "Só as minhas" fica | `Causa` não traz o nome do responsável |
| Revisar = "conferir à mão" misturado às causas | Vira a aba "Para conferir à mão" | Na 004, "não apurado" não é pendência |
| "Exportar planilha" | Fora | Decisão 12 |
| "Prévia 2027" no cliente | Aba "em breve" | É da 014 |
| Frase da IA sobre o emissor ("pedir ao fornecedor") | Fora | É texto da 017 e da 006 |
| Barras em azul-claro (#9DBFC6) | Barras na cor primária, com o mês atual em negrito e escrito "atual" | Contraste de 1,96 contra o mínimo de 3 (decisão 11) |

### Segurança da parte

| Parte | Por onde | Proteções |
|---|---|---|
| Telas | Só `api/v1` (`ROTAS_V1_ANALISE`, `ROTAS_V1` da 001 e o `chamarApi`), com sessão em cookie HTTP-only | O navegador **não** importa `@supabase/*` (lint nas pastas novas, mais um teste que varre os imports). O `chamarApi` recusa caminho fora de `/api/v1/` (já existe) |
| Rotas | **Nenhuma rota nova na 005.** Se alguma aparecer, a frente para e abre pedido: toda rota nova teria `definirRota`, limite em `limites.ts`, Zod `strictObject` e papel | Papel e limite das rotas da 004 valem como estão. A 005 não os contorna |
| Papel | `useEu` dá o papel; `leitura` não vê botão de escrita; o servidor continua a barrar (403) | A tela esconde por clareza; quem protege é a API. Teste: `leitura` com requisição forçada recebe 403 e a tela mostra o texto |
| Conta | `somenteLeitura` da 008 desabilita a escrita; 422 `CONTA_SUSPENSA` tem texto | Hook `useContaSomenteLeitura` exportado pela feature `plano` (ponto de contato) |
| Entradas | Todo parâmetro de consulta montado pela tela passa pelo **Zod estrito da 004** em teste | Parâmetro extra ou inválido falha o teste; a tela nunca envia campo fora do contrato |
| Limites | Orçamento de chamadas por tela (critério 17); busca com espera e cancelamento; `LIMITE` tratado | Tela não faz laço de requisição sem teto |
| Dados | Nada pessoal em URL, em cache persistido, em `storage` ou em `console` | Seção de LGPD; critérios 14 e 15 |
| Conteúdo | Texto da API sempre como texto | Sem `dangerouslySetInnerHTML` (lint) |

### Critérios de aceite

1. **Painel:** os quatro números vêm do `resumo` do período; conformidade nula mostra "—"; 9.999 pontos-base mostra "99,9%"; só 10.000 mostra "100%"; `valorEmJogo2027` nulo mostra "ainda não calculado", nunca "R$ 0,00".
2. **"Não apurado" nunca é verde:** nenhuma tela usa o tom de sucesso para `nao_apurado`, `sem_analise`, "sem dados" ou "para conferir à mão"; cliente com nota sem conferir não é "conforme".
3. **Clientes:** a lista junta cadastro e placar pelo `clienteId`; os seis chips têm contagem correta pelas regras do grupo; cliente sem placar é "sem dados do mês"; a busca não usa a URL; passar do teto mostra aviso.
4. **Cliente:** as abas aparecem na ordem definida, a Visão geral usa `placarDoCliente` e `causas` do cliente, e uma aba que falha não derruba o cabeçalho.
5. **Causas:** a lista vem de `causas` com os filtros da tela; um filtro vira exatamente o parâmetro da 004 (teste de Zod estrito); "Só as minhas" envia `responsavelId=eu`.
6. **Baixar:** "Marcar como resolvida" tira a causa da lista na hora; erro do servidor devolve a causa e mostra o motivo; "Desfazer" chama `reabrirCausa`; `JA_BAIXADA` refaz a lista sem alarme.
7. **Ignorar:** só existem os quatro motivos da 004, sem campo de texto; o diálogo conta as notas; ignorar uma pendência não mexe nas outras da causa.
8. **Reabrir:** funciona nas abas Já resolvidas e Ignoradas, para causa e para pendência.
9. **Papéis e conta:** `leitura` não vê botão de escrita; conta suspensa desabilita com a razão em texto; as duas condições juntas funcionam; 403 e 422 de uma conta que mudou depois aparecem como texto.
10. **Simples:** `GET` preenche o formulário; vírgula vira ponto; valor fora do formato é recusado na tela com mensagem de campo; salvar manda a lista inteira; depois de salvar, "Conferir as notas de novo" chama `reanalisar` e mostra a quantidade; `LIMITE` e os motivos de regra (`ESCOPO_GRANDE`, `CLIENTE_INATIVO`, `COMPETENCIA_FUTURA`) têm texto claro.
11. **Nota faltando:** os dois tipos aparecem com o texto certo; ignorar usa os três motivos; "Pedir ao cliente" leva à aba Link de envio.
12. **Busca:** abre com `Ctrl+K` e `Cmd+K`, por qualquer tela; chave de 44 e de 50 dígitos usam `POST` e nunca `GET`; a chave não está em URL, `queryKey`, `aria-live`, `console` nem `storage`; nota não achada diz a mesma frase em qualquer caso; Esc devolve o foco; fechar limpa o campo.
13. **Atalhos:** as letras só agem com o foco na lista, nunca em campo; toda ação por tecla existe como botão; `R` e `I` não agem para `leitura` nem com conta suspensa; a janela de atalhos abre com `?`.
14. **LGPD na tela:** a sonda (CPF, nome de pessoa e chave inteira fictícios nas respostas simuladas) não aparece no DOM, na URL, no `storage` nem em `console`; `Pendencia.dados` não é renderizado.
15. **Sem dado pessoal em URL:** nenhuma navegação desta feature coloca texto digitado ou chave na URL (teste sobre todas as chamadas a `router.push`/`replace` e `Link`).
16. **Acessibilidade:** `axe` sem violação em cada tela nos estados carregando, vazio, erro e com dados; foco visível; ordem de foco lógica; alvo de toque de pelo menos 44 px; os diálogos prendem e devolvem o foco; a lista de causas devolve o foco à próxima causa quando uma sai; os avisos de baixa e de resultado da busca chegam ao leitor de tela (`role="status"`); contraste mínimo de 4,5 para texto e 3 para elementos gráficos nos pares do `globals.css` (teste de contraste); nada depende só de cor (todo selo tem texto e ícone); respeita `prefers-reduced-motion`; a 320 px de largura nada se perde na horizontal (tabela rola dentro do seu bloco).
17. **Orçamento de chamadas:** a abertura a frio do painel faz no máximo 16 `GET` (incluindo `eu` e `plano`); Clientes, no máximo 8; Pendências, no máximo 9; a busca, uma chamada por pausa na digitação, com a anterior cancelada.
18. **Contrato:** `tsc` compila a 005 inteira contra `v1-analise.ts`; os pedidos P1 a P5 estão marcados no código com `// pedido-004-Pn`, e removê-los é a única mudança quando a 004 os atender.
19. **Menu:** "Painel" e "Pendências" navegam; "Pendências" mostra `abertas` do `resumo` sem competência; some a contagem quando é zero; o nome acessível é "Pendências, 37 abertas".
20. **Fronteira:** nenhum arquivo fora da lista de "Fronteira de arquivos" muda, fora os pontos de contato listados no PR.

### Contratos congelados

**Endereços das telas.** Outras specs só linkam por estes caminhos. Parâmetro desconhecido é ignorado; valor inválido cai no padrão.

```
/painel?competencia=2026-11
/clientes?enquadramento&responsavel&situacao&grupo&ordem&pagina&competencia          (sem texto de busca)
/clientes/{id}?aba=visao|pendencias|notas|simples|cadastro|contatos|link-de-envio&competencia
/pendencias?aba=abertas|resolvidas|ignoradas|a-conferir|faltando
           &modo=causa|nota&severidade&codigo&clienteId&responsavel=eu|{uuid}
           &competencia&simulado=sim|nao&ordem=severidade|valor|notas|recentes&pagina
```

**Camada de dados** (`apps/web/features/analise`, índice público; 006 e 007 só importam por aqui):

```ts
// api: uma função por rota da 004 que a 005 usa; todas via chamarApi / chamarApiLista, só /api/v1/
// hooks (TanStack Query; chaves sob ["analise", ...] e CHAVES_DA_ANALISE exportada para invalidar)
useResumo(f: { competencia?: string; responsavelId?: string });
useClientesDoResumo(f: { competencia?: string; responsavelId?: string; ordem: Ordem; pagina: number; porPagina: number });
useCarteiraCompleta(competencia?: string): { clientes: ClienteComPlacar[]; truncada: boolean; ... };  // junta cadastro e placar
usePlacarDoCliente(clienteId: string, competencia?: string);
useSerieDeConformidade(competencias: string[], clienteId?: string);                    // N chamadas a resumo ou placarDoCliente
useCausas(f: FiltrosDeCausas);  useCausa(id: string);  usePendenciasDaCausa(id: string, f);
useNotas(f: FiltrosDeNotas);    useBuscarNota();                                       // mutação: a chave não vira queryKey
useFaltando(f: FiltrosDeFaltando);  useCatalogo();
useSimplesDoCliente(clienteId: string);  useSalvarSimples(clienteId: string);  useReanalisar();
useCorrigirCausa(); useIgnorarCausa(); useReabrirCausa();
useCorrigirPendencia(); useIgnorarPendencia(); useReabrirPendencia(); useIgnorarFaltando();
// toda mutação de baixa: atualização otimista da lista de causas, reversão no erro, invalidação ["analise"] no fim
```

**Regras de apresentação** (`features/analise/model`, funções puras, sem relógio nem DOM; o relógio entra como argumento):

```ts
type GrupoDoCliente = "sem_dados" | "sem_notas" | "bloqueio" | "pendencia" | "para_conferir" | "conforme";
grupoDoCliente(placar: Placar | null): GrupoDoCliente;
formatarConformidade(bp: number | null): string;              // "91,4%" | "—"; trunca para 1 casa, 10000 é "100%"
formatarReais(valor: Decimal | null, quandoNulo?: string): string;   // "R$ 1.234,56"; sem passar por number
formatarDecimalDeAliquota(valor: string): string;             // "0.9" -> "0,9%"
rotuloDoResultado(r: ResultadoDaAnalise | "sem_analise", simulado: boolean): { texto: string; tom: Tom; icone: Icone };
rotuloDaSeveridade(s: Severidade): { texto: string; tom: Tom; icone: Icone };
competenciaAtual(agora: Date): string;                         // "yyyy-MM" no fuso America/Sao_Paulo
ultimasCompetencias(quantas: number, agora: Date): string[];   // da mais recente para a mais antiga
rotuloDaCompetencia(c: string): string;                        // "novembro de 2026"
textoDoFaltando(f: NotaFaltando): string;
mensagemDaRegraDaAnalise(codigo: (typeof MOTIVOS_DE_REGRA_DA_ANALISE)[number]): string;
detectarChaveDeAcesso(texto: string): { tipo: "chave"; chave: string } | { tipo: "incompleta"; digitos: number } | null;
consultaDeCausas(f: FiltrosDeCausas): URLSearchParams;         // só parâmetros do Zod da 004
PONTES: { nota; avisarCliente; relatorioDoCliente; relatorios; importar; linkDeEnvio }   // cada uma com `ativa`
```

**Nomes acessíveis congelados** (os testes de componente e o e2e procuram por eles):
botões "Marcar como resolvida", "Ignorar…", "Desfazer", "Reabrir", "Avisar o cliente", "Ver as notas", "Buscar", "Salvar", "Conferir as notas de novo", "Pedir ao cliente"; diálogos "Buscar", "Por que ignorar?" e "Atalhos de teclado"; listas "Causas abertas", "Notas do cliente" e "Resultados da busca"; abas "Visão geral", "Pendências", "Notas", "Simples".

**Pontos de contato com o que já existe:**

- Props opcionais novas: `abaInicial` em `shared/ui/abas.tsx` e comparação por `?aba=` em `shared/ui/navegacao-em-abas.tsx` (compatíveis; quem usa hoje não muda).
- `useContaSomenteLeitura` exportado por `features/plano`.

### Testes esperados

- **Regras de apresentação** (unitário, `features/analise/model`):
  - conformidade: nulo, 0, 9.730, 9.999, 10.000;
  - reais: `"0.00"`, `"1234.56"`, `"9007199254740993.00"` (acima de 2^53, sem perda), negativo, nulo;
  - `grupoDoCliente` para cada um dos seis grupos e para as bordas (naoApuradas maior que zero com abertas zero não é "conforme");
  - `rotuloDoResultado` para todos os valores: nenhum `nao_apurado`, `sem_analise` ou `fora_da_reforma` sai com tom de sucesso (varre `RESULTADOS_DA_ANALISE`);
  - competências na virada de mês e de ano, e no fuso de São Paulo (23h de 30/11 em São Paulo ainda é novembro);
  - `detectarChaveDeAcesso` com 43, 44 (com espaços, pontos e traços), 45, 50 dígitos e com letras;
  - `consultaDeCausas` e demais montadores: cada saída passa pelo `parse` do `strictObject` da 004;
  - `mensagemDaRegraDaAnalise` cobre todo o `MOTIVOS_DE_REGRA_DA_ANALISE`.
- **Contraste** (`contraste.test.ts`): cada par texto e fundo dos tokens usados pelas telas dá pelo menos 4,5; cada cor de elemento gráfico dá pelo menos 3.
- **Componentes** (Vitest, Testing Library, `api-simulada`, `vitest-axe`), uma suíte por tela, cada uma com carregando, vazio, erro, com dados, `leitura` e conta suspensa, mais axe:
  - Painel: números do `resumo`, "—" sem nota conferida, aviso de `semAnalise` com nova consulta, `valorEmJogo2027` nulo, erro isolado por bloco;
  - Clientes: junção, seis chips com contagem, cliente sem placar, teto de 500, busca sem URL;
  - Cliente: abas, Visão geral, aviso do Simples, aba falhando sozinha, `NAO_ENCONTRADO`;
  - Pendências: filtros viram parâmetros, baixa otimista, desfazer, `JA_BAIXADA`, erro devolve a causa, ignorar sem texto livre, reabrir, "Para conferir à mão", "Notas faltando";
  - Simples: vírgula e ponto, validação, enviar lista inteira, reanalisar, `LIMITE`, `leitura`;
  - Busca: abre com `Ctrl+K`; espera de 250 ms e cancelamento; chave por `POST`; frase igual para nota não achada; foco devolvido; limpeza ao fechar; leitor de tela anuncia a quantidade, nunca a chave.
- **Teclado:** setas movem o foco entre causas; `R`, `I`, `A` e `Enter` só agem com o foco na lista; nada age dentro de campo; foco vai para a próxima causa quando uma sai; toda ação por tecla existe como botão.
- **Sonda de LGPD:** respostas simuladas com CPF, nome de pessoa e chave de 44 dígitos nos campos que não deveriam existir (`dados`, `clienteNome` mal-formado, `chaveMascarada` crua); o teste varre o DOM, as URLs, `localStorage`, `sessionStorage` e as chamadas a `console.*`.
- **Orçamento de chamadas:** contagem dos pedidos em `api-simulada` por tela (critério 17).
- **Fronteira de imports:** teste que falha se alguma pasta nova importar `@supabase/*`, `console` ou `dangerouslySetInnerHTML`; e se uma feature importar o interior de outra (só o índice).
- **e2e** (Playwright, pela tela, depois que a 004 estiver na `main`): importar um lote com 6 notas da mesma causa; ver 1 causa com 6 notas; marcar como resolvida e ver o placar mudar; desfazer; ignorar com motivo; a busca por `Ctrl+K` e por chave colada, só por teclado; informar o Simples e conferir de novo; `leitura` sem botões e com 403 numa chamada forçada; conta suspensa. **axe** injetado (`axe-core` que já está em `apps/web`) em painel, clientes, cliente e pendências.
- **Banco:** nenhum teste pgTAP novo. A faixa de migração `20261127200000` e os pgTAP 80 a 84 ficam reservados e **sem uso**.

### Fronteira de arquivos

- **Escreve:**
  - `apps/web/features/analise/**` (api, hooks, model e índice; é a camada de dados)
  - `apps/web/features/painel/**`
  - `apps/web/features/pendencias/**`
  - `apps/web/features/busca/**`
  - `apps/web/features/clientes/**` (lista com placar, filtros, visão geral, notas, Simples; muda `lista-de-clientes.tsx`, `detalhe-do-cliente.tsx`, `model/filtros.ts` e os testes)
  - `apps/web/app/(logado)/painel/**` e `apps/web/app/(logado)/pendencias/**` (rotas finas)
  - `apps/web/app/(logado)/clientes/page.tsx` e `clientes/[id]/page.tsx` (leem `searchParams`)
  - `apps/web/shared/ui/` novos: `dialogo.tsx`, `barras-por-mes.tsx`, `selo-de-severidade.tsx`, `caixa-de-busca.tsx` (e os testes)
  - `apps/web/shared/testes/exemplos-analise.ts` (fixtures fictícias)
  - `e2e/carteira-*.spec.ts`
- **Pontos de contato pequenos, listados no PR:**
  - `apps/web/shared/ui/menu-lateral.tsx` (itens Painel e Pendências, contagem; `ItemDoMenu` ganha dois valores) e `apps/web/features/sessao/ui/guarda-de-sessao.tsx` (qual item fica ativo; destino do login, se a decisão 1 for aprovada) e `apps/web/app/page.tsx` (destino inicial)
  - `apps/web/shared/ui/abas.tsx` e `apps/web/shared/ui/navegacao-em-abas.tsx` (props opcionais)
  - `apps/web/features/plano/index.ts` e um hook novo `useContaSomenteLeitura`
  - `apps/web/shared/lib/rotulos.ts` (rótulos novos, sem mexer nos existentes)
  - `eslint.config.mjs` (regras para as pastas novas: sem `console`, sem `@supabase/*`, sem `dangerouslySetInnerHTML`)
- **Não escreve:**
  - `apps/web/shared/contratos/**` (a 004 dona do `v1-analise.ts`), `apps/web/server/**`, `apps/web/app/api/**`, `supabase/**`, `apps/worker/**`, `packages/**`;
  - as telas da 006 (`app/(logado)/notas/**`, `features/nota*`), da 007 (`app/(logado)/relatorios/**`, `features/relatorio*`) e `features/{importar,quarentena,link-envio,conexoes,whatsapp}/**`.
- **Ordem com as frentes paralelas:**
  - **004 → 005:** começa quando o passo 0 da 004 (tipos, `v1-analise.ts`, catálogo e tabelas) estiver na `main`. Antes disso a 005 só tem este documento.
  - **005 ↔ 006 e 007:** a 006 e a 007 **importam** `@/features/analise` pelo índice e não o editam; os hooks que só elas usam (`analiseDaNota`, relatório) ficam dentro das features delas. Se a 006 ou a 007 precisarem de um hook novo na camada de dados, pedem à 005.
  - **Cliente:** só a 005 mexe em `detalhe-do-cliente.tsx`. Os botões "Avisar o cliente" e "Relatório do cliente" são links de `PONTES`, então a 006 e a 007 não tocam esse arquivo.
  - **Uma divergência a corrigir na 004:** a 003 e a 004 citam `apps/web/app/(app)/**`, mas o código real usa `apps/web/app/(logado)/**`. Esta spec usa o nome real.

### Decisões para o Alberto

Enquanto a decisão não vem, vale o comportamento seguro da coluna do meio.

| # | Decisão | Comportamento seguro até a resposta (e recomendação) | Responsável | Resposta e data |
|---|---|---|---|---|
| 1 | Página inicial depois do login: `/painel` ou `/clientes` | Fica `/clientes`, como hoje. **Recomendo `/painel`**, que é o que o protótipo aprovado mostra primeiro | Alberto | |
| 2 | Meta de conformidade do escritório (o "98%" do protótipo) | Fora do MVP, sem tela de configuração. **Recomendo deixar para depois**: sem número que o escritório definiu, uma meta inventada engana | Alberto | |
| 3 | **Pedido de mudança no contrato da 004, P1:** `Pendencia` (lista da causa) trazer a nota (`nota: { numero, modelo, serie, emitidaEm }`, sem chave) | A linha da causa mostra item, campo e valores, e o link "Abrir a nota". **Recomendo aprovar**: é a razão de ser do "ver as 6 notas"; sem isso a causa expandida não diz quais notas são | Alberto, com o autor da 004 | Aceito e já na 004 (`nota: { id, numero, modelo, serie, emitidaEm }`). Coordenador, 25/11/2026 |
| 4 | **P2:** `catalogo` trazer `atividadesSimples: { codigo, nome }[]` | Campo de dois dígitos com ajuda em texto. **Recomendo aprovar**: atividade errada gera conferência errada do Simples, e uma lista fechada evita o erro | Alberto, com o autor da 004 | Aceito e já na 004. Coordenador, 25/11/2026 |
| 5 | **P3 (esclarecimento, não é mudança):** o `PUT /clientes/{id}/simples` substitui a lista de alíquotas inteira? | A tela envia sempre a lista inteira e não oferece "remover linha". **Recomendo "substitui"**, que deixa a tela simples | Autor da 004 | Substitui a lista inteira, escrito na 004. Coordenador, 25/11/2026 |
| 6 | **P4:** `NotaAnalisada` trazer `motivosNaoApurado` e `GET /notas` aceitar `motivo` | A aba "Para conferir à mão" lista as notas sem agrupar por motivo; o motivo exato está na 006. **Recomendo aprovar, mas não bloqueia o piloto** | Alberto | Aceito e já na 004. Coordenador, 25/11/2026 |
| 7 | **P5:** rota de série mensal do placar para o gráfico | Seis chamadas ao `resumo` e ao `placarDoCliente`. **Recomendo não pedir agora** e rever se o orçamento de chamadas doer | Alberto | Não pedir agora. Coordenador, 25/11/2026 |
| 8 | **P6 (opcional):** `Placar` trazer contagem por código para o gráfico "Onde estão os erros" do protótipo | Entra "Causas que mais pesam" no lugar. **Recomendo não pedir**: a lista de causas diz mais que um gráfico de barras | Alberto | Não pedir. Coordenador, 25/11/2026 |
| 9 | Tirar o `q` (busca por nome ou CNPJ) da URL da lista de clientes (hoje vem da 001) | Sai da URL e fica em estado do componente. **Recomendo aprovar**: razão social de MEI é nome de pessoa | Alberto | |
| 10 | Quem é dona da camada de dados `features/analise` | A 005, no primeiro PR; 006 e 007 só importam. **Recomendo isto** para não haver dois clientes da mesma API. Se a 006 ou a 007 precisarem agora, o coordenador libera o primeiro PR antes | Alberto, como coordenador | |
| 11 | Mudar a cor das barras do gráfico (a do protótipo tem contraste 1,96, e o mínimo é 3) | Barras na cor primária, com o mês atual em negrito e escrito "atual". **Recomendo aprovar**: é correção de acessibilidade, sem mudar o desenho | Alberto | |
| 12 | Exportar planilha (a 000 diz que entra no MVP; a 004 não tem rota) | Fora. **Recomendo uma fatia depois do piloto**: CSV gerado no navegador só da lista que está na tela, com neutralização de fórmulas (`=`, `+`, `-`, `@` no início da célula), ou rota de servidor com registro na trilha | Alberto | |
| 13 | Teto de 500 clientes carregados no navegador e carga completa em vez de rota de junção | Vale o teto, com aviso. **Recomendo manter** enquanto o maior plano for 150; passar disso pede rota nova na 004 | Alberto | |
| 14 | Confirmar que a 005 usa `catalogo` e `reanalisar`, que a lista "o que cada feature consome" da 004 não cita para ela | Usa as duas: o catálogo nomeia filtros e motivos, e a reanálise fecha o fluxo do Simples. Não é rota nova nem mudança de formato. **Recomendo confirmar** | Alberto, com o autor da 004 | Confirmado: a 004 já lista as duas para a 005. Coordenador, 25/11/2026 |
| 15 | Os caminhos das pontes (`/notas/{id}`, `/clientes/{id}/avisar`, `/relatorios?clienteId=`, `/relatorios`) | Valem os da tabela, desligados até a 006 e a 007 confirmarem. **Recomendo o coordenador conferir os quatro nas specs delas** | Coordenador | Conferido: `/notas/{id}` e `/clientes/{id}/avisar` batem com a 006; o relatório do cliente vira `/relatorios?clienteId=&competencia=`, página única da 007. Coordenador, 25/11/2026 |
| 16 | A 004 (decisão 13) pode limitar "ignorar" ao dono nas pendências que bloqueiam | A tela segue a regra atual (dono e analista) e concentra a checagem em uma função `podeIgnorar(papel, severidade)`. Se a 004 mudar, é uma linha | Alberto | A 004 ficou com dono e analista (Alberto, 25/11/2026). `podeIgnorar` continua como função única. Coordenador, 25/11/2026 |

## Fase 2 — Exploração

Achados da codebase em 25/11/2026 (`worktrees/conforma/specs-piloto`):

- **O que já existe e se reaproveita**
  - O padrão de feature (`ui/`, `hooks/`, `api/`, `model/` e `index.ts`) e as telas da 003 e da 008 como referência; `features/plano` mostra a forma de `CHAVES_DO_PLANO`, hooks com `staleTime` e mutações que invalidam.
  - `shared/ui`: `Abas` (estado local, com `emBreve`), `NavegacaoEmAbas` (abas por caminho), `Tabela`, `Paginacao`, `Estados`, `Aviso`, `Botao`, `Campo`, `Selo` (em `marca.tsx`), `CabecalhoDePagina` e `Bloco`.
  - `shared/lib`: `chamarApi` e `chamarApiLista` (só aceitam `/api/v1/`), `ErroDeApi`, `mensagemParaPessoa` (já traduz `LIMITE` e `CONTA_SUSPENSA`), `formatarData` e `formatarDataHora` (fuso de São Paulo), `chaves-de-consulta`.
  - `shared/testes`: `api-simulada`, `axe` (`vitest-axe`), `exemplos` (fixtures `.test`) e `renderizar`.
  - `useEu` dá o papel; `features/plano` sabe se a conta está só para leitura (`conta.somenteLeitura`), mas não exporta isso.
  - O link "Pular para o conteúdo" e o `<main id="conteudo">` já existem no `GuardaDeSessao`.
- **O que falta e a 005 cria**
  - Painel e Pendências no menu: hoje são itens "em breve" sem `href`, e o tipo `ItemDoMenu` só conhece clientes, importar e configurações. O login e o logo levam a `/clientes`, e `app/page.tsx` redireciona para lá.
  - Na tela do cliente (001), as abas "Notas" e "Pendências" são `emBreve` com texto de espaço reservado: a 005 as preenche.
  - Diálogo, gráfico de barras, selo de gravidade e formatação de `Decimal` em reais (o `formatarMoeda` atual recebe `number`).
  - Nenhuma regra de lint impede `@supabase/*` ou `console` no front hoje.
- **Para evitar**
  - `Abas` guarda a aba só em estado local; trocar a aba não muda a URL. Por isso o `?aba=` do cliente vale só para a abertura.
  - A lista de clientes da 001 põe o `q` na URL e tem teste para isso: o teste muda junto com a decisão 9.
  - A 004 limita leitura a 300 por minuto por pessoa, e o painel faz cerca de 14 chamadas: o orçamento é teste, não promessa.
  - A 003 e a 004 citam `app/(app)`; o nome real é `app/(logado)`.
  - O protótipo usa a cor `#9DBFC6` nas barras (contraste 1,96), números e nomes fictícios, e uma coluna que depende de dado que a 004 não traz: nada disso é copiado.
- **A resolver na implementação**
  - Se `GET /analise/clientes` devolve também clientes sem nota no período (a 004 diz "uma linha de placar por cliente e competência"); a regra "sem linha é sem dados" cobre os dois casos, mas a contagem do chip "Sem notas no mês" muda.
  - Se o Firefox, nos dois navegadores do CI, deixa o `preventDefault` do `Ctrl+K` valer.
  - Como o leitor de tela anuncia a lista de causas com cartões longos; o teste manual com NVDA e VoiceOver entra no passo 12, antes do piloto.

## Fase 3 — Plano + TDD  [PORTÃO 2: aprovado pelo Alberto em 25/11/2026]

| # | Passo | Teste vermelho primeiro | Quem |
|---|---|---|---|
| 0 | **Esperar o contrato:** o passo 0 da 004 na `main`. Conferir `ROTAS_V1_ANALISE` e os tipos; marcar P1 a P5 | `tsc` do esqueleto da `features/analise` contra `v1-analise.ts` | dev-frontend |
| 1 | **Regras de apresentação** (`features/analise/model`): conformidade, reais, grupo do cliente, rótulos, competências, chave de acesso, montadores de consulta, mensagens de regra, pontes; e o teste de contraste dos tokens | tudo o que a lista "Regras de apresentação" pede, inclusive 9.999 pontos-base, `"9007199254740993.00"`, e o Zod estrito da 004 | dev-frontend |
| 2 | **Camada de dados** (`features/analise/{api,hooks}` e o índice): cliente de cada rota, chaves, hooks, baixa otimista e carteira completa | uma chamada por hook com `api-simulada`; reversão no erro; teto de 500; chave de acesso fora de `queryKey` | dev-frontend |
| 3 | **Casca comum:** menu (Painel e Pendências, contagem), `useContaSomenteLeitura`, `Dialogo`, `BarrasPorMes`, `SeloDeSeveridade`, props de `Abas` e `NavegacaoEmAbas`, regras de lint | axe dos componentes; foco preso e devolvido no diálogo; nome acessível "Pendências, 37 abertas"; lint falha em `console` e `@supabase/*` | dev-frontend |
| 4 | **Clientes e Cliente (leitura):** lista com placar, chips, visão geral, aba Notas, e o `q` fora da URL | junção, seis chips, cliente sem placar, aviso de teto, `NAO_ENCONTRADO`, axe | dev-frontend |
| 5 | **Pendências (leitura):** abas, filtros, cartão da causa, "Por nota", "Para conferir à mão" e "Notas faltando" | filtros viram o Zod da 004; estados vazios que não dizem "tudo certo" quando há não apurado | dev-frontend |
| 6 | **Pendências (escrita):** resolver, desfazer, ignorar com motivo, reabrir; teclado e janela de atalhos | baixa otimista e reversão; `JA_BAIXADA`; `leitura` e conta suspensa; letras só com o foco na lista | dev-frontend |
| 7 | **Painel:** quatro números, série de seis meses, causas e clientes de atenção, avisos e `semAnalise` com nova consulta | "—" sem nota conferida; "ainda não calculado"; orçamento de chamadas | dev-frontend |
| 8 | **Busca (Ctrl+K):** diálogo, espera e cancelamento, chave por `POST`, ações, anúncio para leitor de tela | chave fora de URL, `queryKey`, `aria-live` e `console`; frase única para nota não achada; foco devolvido | dev-frontend |
| 9 | **Simples** (aba do cliente): formulário, validação, salvar, "Conferir as notas de novo" | vírgula e ponto, lista inteira, `LIMITE`, motivos de regra, `leitura` | dev-frontend |
| 10 | **Sonda de LGPD, fronteira de imports e orçamento de chamadas** em todas as telas | CPF, nome e chave fictícios não aparecem em DOM, URL, `storage` e `console`; imports proibidos falham | seguranca-lgpd, dev-frontend |
| 11 | **Volume:** carteira de 150 clientes com 12 meses, o maior cliente e a causa de 2.000 pendências, com fixtures fictícias | a tela não trava; paginação respeita 20 por vez; orçamento mantido | qa-e2e |
| 12 | **e2e e acessibilidade com o pipeline real da 004** (depois da 004 na `main`): os cenários da lista de testes, `axe-core` nas quatro telas, e leitura com NVDA e VoiceOver | seis notas, uma causa, baixa, desfazer; busca só por teclado; matriz de papéis; conta suspensa | qa-e2e, seguranca-lgpd |
| 13 | **Ligar as pontes** (006 e 007 na `main`): trocar os interruptores de `PONTES` e conferir os caminhos; e a decisão 1 (destino do login) | cada link leva a uma página que existe; sem 404 | dev-frontend |

Paralelo: 1 e 2 correm juntos depois do 0; 3 depende de 1; 4, 5, 7, 8 e 9 dependem de 2 e 3 e correm em paralelo entre si (cada um na sua feature); 6 depende de 5; 10 acompanha cada tela e fecha no fim; 11 depende de 4, 5 e 7; 12 depende da 004 completa; 13 é o último. Fatias verticais entregáveis, cada uma revisável sozinha: (a) regras e camada de dados, (b) casca comum, (c) clientes e cliente, (d) pendências, (e) painel, (f) busca, (g) Simples, (h) provas e pontes.

### Dependências

- **004:** o passo 0 (tipos, `v1-analise.ts`, catálogo e tabelas) na `main` para começar; a 004 inteira para o e2e e para o piloto. Pedidos P1 a P5 pendentes.
- **001:** `useEu`, papéis, cadastro e lista de clientes, `chamarApi`, `GuardaDeSessao` e o padrão de feature.
- **003:** a aba Link de envio do cliente, a tela Importar e o fluxo de lotes que produzem as notas.
- **008:** `conta.somenteLeitura`, a faixa da conta e o limite de CNPJs (teto do plano de 150).
- **006 e 007:** só as pontes do passo 13; as telas delas não bloqueiam a 005 até lá.
- **Libera:** o piloto, a 013 (links do resumo da manhã, que usam `/pendencias?responsavel=eu`) e, por `features/analise`, a 006 e a 007.
