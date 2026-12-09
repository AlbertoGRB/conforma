# Spec — Conforma · Relatório do cliente em PDF

- ID: 007
- Autor (agente): Criador
- Data: 24/11/2026
- Tier: T2 (dado de cliente do escritório e IA)
- Status: aprovada nos Portões 1 e 2 em 25/11/2026; as decisões sem resposta na tabela ficam como a recomendação
- Branch: feat-relatorio   ·   Worktree: worktrees/conforma/feat-relatorio
- Tamanho: M · complexidade média · paraleliza por dentro (spike do PDF ∥ domínio puro ∥ banco; depois API e worker; a tela começa quando o contrato estiver na `main`) · depende de: 004 (contrato congelado), 017, 001 e 008 (e a fila e o Storage da 003) · libera: 012 e 014 (reaproveitam o gerador de PDF e a marca)

## Fase 0 — Kickoff

### Contexto

O relatório é o que o escritório leva ao cliente: a prova do valor do trabalho, com a marca do escritório. A spec 000 pede a "venda de resultado": o contador mostra "conferimos 412 notas, apontamos 2 com risco de recusa, corrigimos 48" e justifica a mensalidade.

A 004 entrega os números (placar, causas, nota faltando, valor em jogo). A 017 entrega o texto do recado, sem número inventado. Esta spec junta os dois num PDF de uma a poucas páginas:

- o placar do cliente na competência;
- o que ainda falta resolver, por causa, com a orientação;
- o valor em jogo e a projeção parcial de 2027;
- a nota que falta;
- um recado do escritório, que uma pessoa revisa antes de o PDF existir;
- a marca (logo, nome e cor) do escritório.

A regra do produto vale aqui também: **o relatório não mostra como certo o que não foi conferido.** Nota sem análise, nota "não apurada" e nota simulada aparecem à parte, com o nome certo, e nunca entram no percentual de conformidade.

### O que foi medido, e o que ainda falta medir

| Número | De onde vem | Reproduzir |
|---|---|---|
| O logo do escritório tem no máximo 1 MB e é PNG, JPG ou SVG sem script | spec 001, `enviarLogo` | `apps/web/server/servicos/escritorio.ts` |
| O XML some do Storage em 30, 60 ou 90 dias (padrão 90); a nota lida fica | spec 003 | — |
| `pdfmake` 0.3.15 é a versão atual no npm, licença MIT, Node 20.19 ou mais (o worker pede 24.22) | consulta ao registro em 24/11/2026 | `npm view pdfmake version license engines` |
| Tempo, tamanho e memória da geração (spike do passo 0, 25/11/2026, dado fictício, Node 24.22.3, `pdfmake` 0.3.15, `pdfjs-dist` 6.5.438, `@types/pdfmake` 0.3.3) | `apps/worker/src/relatorio/desempenho.test.ts` | `pnpm vitest run apps/worker/src/relatorio --disable-console-intercept` |
| **Ainda não medido:** o maior caso (cliente com mais causas e mais notas com pendência aberta) | depende do lote real, que espera a autorização do dono dos dados (decisão 4 da 004) | consultas do piloto, guardadas fora do repositório público, escritas no passo 9 e rodadas no piloto |

**Spike do PDF (passo 0): veredito VAI, com um ajuste na meta de memória.** Documento A4, margem de 40 pt, IBM Plex Sans Regular e Bold embutidas, logo PNG e JPG, cartões, rodapé "Página N de M" e tabela de 200 linhas (seis páginas). O texto extraído com `pdfjs-dist` traz todos os acentos do teste ("Conformidade", "ação", "não apurado", "São Paulo", "R$ 1.234,56"), e o "Página N de M" sai certo em toda página.

| Caso | Tempo (p50, p95, máximo) | Tamanho | Meta |
|---|---|---|---|
| Sem anexo, 20 PDFs seguidos | 26 a 45 ms, 33 a 55 ms, 66 a 108 ms | 28 KB | p95 5 s, 600 KB: folga de 100 vezes no tempo |
| Maior caso (200 linhas, logo PNG de 1 MB, JPG), 20 PDFs seguidos | 87 a 111 ms, 91 a 123 ms, 92 a 130 ms | 1.020 KB | p95 15 s, 2 MB |
| Pior caso (dois logos de 1 MB, 200 linhas), 1 PDF | 149 ms | 1.996 KB | teto 5 MB |

- A faixa de cada tempo vem de três rodadas do teste na mesma máquina. O tempo fica abaixo de 1 % da meta; o limite real do PDF é o logo (o PDF cresce o tamanho do logo, byte a byte), não o texto.
- **Fontes embutidas:** os TTF no repositório têm 207 KB (Regular) e 208 KB (Bold). O PDF embute só os caracteres usados: o PDF sem imagem grande inteiro tem 28 KB.
- **Metadados:** título "Relatório de conformidade", autor igual ao nome do escritório, produtor e criador "Conforma", mais as datas de criação e modificação. Sem assunto, sem palavras-chave, sem nome de pessoa. O teste confere cada campo.
- **Memória (a meta não fecha como foi escrita):** em processo isolado, com coleta forçada, o RSS do worker foi de 104 MB (um PDF, antes do aquecimento) para 280 MB depois de 20 PDFs do maior caso e ficou em 281 a 288 MB até o PDF 100; a pilha do V8 ficou fixa em cerca de 21 MB. Não há vazamento linear: a memória sobe em degraus nas primeiras dezenas de PDFs (memória fora da pilha, do alocador) e estabiliza. Dentro do Vitest (patamar já aquecido), a alta nos 20 primeiros foi de 21 a 48 MB, e do PDF 60 ao 100 a variação foi de menos 28 a mais 25 MB. **Proposta de nova meta (decisão 12):** o RSS depois de 100 PDFs seguidos não passa de 50 MB sobre o RSS depois de 60 (sem vazamento), e o worker reserva cerca de 300 MB de memória para a geração, por consumidor.
- **Correção técnica:** na 0.3.15 a imagem entra como texto `data:image/png;base64,...` (os tipos do `@types/pdfmake` 0.3.4 não aceitam `Buffer`), e as fontes entram por caminho de arquivo. `setLocalAccessPolicy` limita a leitura de arquivo à pasta `fontes/` e `setUrlAccessPolicy` recusa toda URL.
- **Tipos:** `@types/pdfmake` 0.3.4 foi publicado em 24/11/2026 e a regra `minimumReleaseAge` do pnpm recusa; entrou a 0.3.3 (a 0.3.5 também é recente demais). O passo 1 pode subir os tipos quando passar o prazo.
- **Ainda não medido:** páginas com texto em cartões de cliente real e a lista de causas inteira; entram na prova de integração do passo 7.

Nenhum número sobre a base de um escritório real é afirmado aqui. Os tetos de linhas do relatório (10 causas, 20 avisos de nota faltando, 200 notas no anexo) são **limites de projeto**, não medidas, e existem para o tamanho do PDF ter fim. As consultas do piloto olham o **maior cliente** (mais causas, mais notas com pendência), porque o defeito de layout e de tamanho mora no cliente grande, não no médio.

Metas a provar no spike e na integração (não são medidas):

- da ordem de gerar até o PDF pronto, p95 de até 5 s sem anexo e até 15 s com o anexo de 200 notas;
- PDF de até 600 KB sem anexo e até 2 MB com anexo e logo de 1 MB; acima de 5 MB o PDF é recusado (`pdf_grande_demais`);
- memória: depois de 20 PDFs seguidos, o processo volta a até 50 MB do patamar inicial (sem vazamento).

### Perguntas e respostas

1. **O que entra no relatório do cliente?**
   - Seções escolhidas na tela: `resumo` (sempre), `valor_em_jogo`, `pendencias` e `anexo_de_notas`. O protótipo aprovado tem as mesmas escolhas ("Resumo de conformidade", "Pendências e como corrigir", "Lista de notas, em anexo"), mais "Prévia de 2027", que é da Fase 2 (014) e fica fora.
   - Linguagem: **para o dono** (frases simples, sem código) ou **para o fiscal** (título e orientação do catálogo da 004, com o código).
2. **De onde vêm os números?** Só do contrato da 004: `GET /clientes/{id}/placar` (e o mesmo para a competência anterior), `GET /causas?clienteId=`, `GET /analise/faltando?clienteId=` e `GET /notas?clienteId=&comPendenciaAberta=sim`. O relatório nunca refaz conta, e nenhum percentual é calculado fora de `conformidadeBp`.
3. **O número do PDF pode diferir do painel?** Não, por construção. Ao montar o rascunho, o servidor lê a 004 uma vez e grava um **retrato** (`dados`) com data e hora. A prévia da tela e o PDF saem desse mesmo retrato, pela mesma função de composição de texto. O PDF diz "dados de dd/MM/yyyy às HH:mm". O painel pode mudar depois, e o relatório gerado não muda.
4. **Quem revisa o recado?** A pessoa. O recado nasce de uma sugestão da IA (017) ou do texto de reserva, aparece num campo editável, e **gerar o PDF exige marcar "Revisei o texto"** (`recadoRevisado: true` no corpo). Sem a marca, a API recusa.
5. **Onde o PDF é gerado?** No worker, por uma fila `relatorios`. A rota só monta o rascunho e enfileira; o PDF aparece em segundos e a tela acompanha o estado. Detalhes em "Opções consideradas".
6. **E o lote para a carteira inteira?** **Fica fora do MVP** (decisão 3). O piloto é de um contador, o recado de cada cliente precisa de revisão humana (000, princípio da IA), e o envio em lote é do plano Carteira (008), que depende de um link público que ainda não existe. O desenho já deixa o caminho aberto: uma linha em `relatorio` e uma mensagem na fila por cliente.
7. **Quem gera e quem baixa?** Dono e analista fazem as duas coisas. `leitura` não vê nem baixa relatório (000: "Relatório do cliente | dona e analista"). Cada download deixa uma linha na trilha.
8. **Quanto tempo o PDF fica?** 12 meses depois de gerado (decisão 1). Rascunho não gerado some em 7 dias.
9. **E o envio ao cliente?** Fora do MVP (decisão 4). O contador baixa o PDF e envia como já faz. O botão "Enviar por e-mail" do protótipo **não aparece** na primeira versão (nada de botão morto). A 016 prevê "o PDF do relatório vai como link na 007", mas o link para quem não tem conta precisa de token próprio e de um tipo de mensagem novo; isso é uma spec seguinte.

### Opções consideradas

| Decisão | Opção | Ganha | Perde | Escolha |
|---|---|---|---|---|
| Onde gerar | A. Na requisição (rota do Next, `runtime nodejs`) | Sem fila; uma tela só | O PDF disputa memória e CPU com as telas; sem repetição; trava a rota se a biblioteca demorar | |
| | B. Fila `relatorios` no worker | Isola CPU e memória; repetição automática; é o mesmo caminho do lote futuro; o worker já tem `service_role` | A tela acompanha um estado (`na_fila`, `gerando`, `pronto`) | **B** |
| Biblioteca | A. `pdfmake` 0.3.15 (sobre PDFKit) | Documento é um objeto de dados, sem JSX nem navegador; fonte TTF embutida (acentos do português); `getBuffer()` devolve `Promise<Buffer>`; cabeçalho, rodapé e "página X de Y" nativos; sem dependência nativa | Layout por objeto, sem CSS; PDF sem tags de acessibilidade (PDF/UA fica fora do MVP) | **A** |
| | B. `@react-pdf/renderer` 4.9 | Componentes React; React 19 suportado desde a 4.1 | O worker roda `node src/servidor.ts` com remoção de tipos, **sem transformar JSX**; exigiria build do worker ou `createElement` à mão; motor de layout próprio com peso | |
| | C. Chromium (Playwright) a partir de HTML | Fidelidade total ao protótipo | Imagem de centenas de MB e centenas de MB de memória por página no Railway; fonte do sistema; superfície de ataque maior (HTML com dado) | |
| Prévia na tela | A. Prévia em HTML com regra própria | Fiel ao protótipo | Dois desenhos podem divergir em número e texto | |
| | B. Uma **composição** pura (`compor(dados)`) que devolve o texto, os cartões e os blocos; a tela e o PDF só desenham | Número e texto nunca divergem; testável sem PDF | Um desenho de cada lado (tela e PDF) | **B** |
| Quando ler a 004 | A. O worker lê na hora de gerar | Dado mais novo | O worker não tem a sessão da pessoa; a leitura teria de duplicar a regra de acesso da 004; o PDF poderia diferir do que a pessoa viu na prévia | |
| | B. A rota lê, com a sessão da pessoa, e grava o retrato; o worker só desenha | A autorização é a da 004 (RLS); o PDF é exatamente o que foi revisado; o worker fica sem regra de negócio | O rascunho envelhece (vence em 24 h) | **B** |
| Recado | A. Gerado na hora de gerar o PDF | Menos um passo | A pessoa não vê o texto antes | |
| | B. Gerado no rascunho, editável, com confirmação | Revisão real | Um passo a mais | **B** |

### Tech sugerida

| Peça | Versão | Observação |
|---|---|---|
| `pdfmake` | 0.3.15, fixada sem `^` | Context7 cobre a 0.3.12. A API usada (`pdfmake.setFonts(...)`, `pdfmake.createPdf(def).getBuffer()`, fontes por caminho de arquivo, PNG e JPG por buffer) é a da 0.3.x; o passo 0 confirma na 0.3.15 antes de qualquer outra coisa. Dependências diretas: `pdfkit`, `xmldoc`, `linebreak`, `@noble/hashes`, `@pdfmake/svg-to-pdfkit` |
| `@types/pdfmake` | 0.3.4 | Só tipos; o passo 0 confere se acompanha a 0.3.15 |
| Fonte | IBM Plex Sans (a do protótipo), regular, itálico e seminegrito, em TTF | Licença OFL; os arquivos e a licença ficam em `apps/worker/src/relatorio/fontes/`. Fonte padrão do PDF (Helvetica) só cobre ANSI e quebraria "ã", "ç" e "é": por isso a fonte é embutida e o teste confere os acentos |
| `pdfjs-dist` | 6.5.x, só `devDependency` do worker | Extrai o texto do PDF nos testes (sonda de LGPD e conferência de número); Node 22.13 ou mais |
| Zod 4, pgmq, Supabase Storage | já fixados | Nenhuma outra dependência nova |

Não há dependência nova na web: o PDF nasce no worker. A web só enfileira e entrega a URL assinada.

### Riscos

| Risco | Efeito | Resposta |
|---|---|---|
| Número do PDF diferente do painel | Perda de confiança no relatório | Retrato único + composição única; teste cruza o placar de uma fixture da 004 com o texto extraído do PDF; o PDF traz data e hora do retrato |
| Relatório sai com análise incompleta e parece "tudo certo" | Cliente acredita em nota que não foi conferida | `semAnalise` maior que zero recusa a geração (`ANALISE_EM_ANDAMENTO`); "não apurada", "fora da reforma" e "simulada" aparecem à parte; `conformidadeBp` nulo recusa (`SEM_NOTAS_CONFERIDAS`) |
| Dado pessoal no PDF (razão social de MEI, recado digitado, descrição de item) | Infração da LGPD | O retrato aceita só campos da lista (Zod estrito); nome de MEI e de empresário individual vira só o CNPJ; o recado digitado passa por varredura de CPF, e-mail e telefone; sonda de texto no PDF |
| Dado de saúde de cliente de clínica | Dado sensível exposto | O relatório não leva NCM, NBS, descrição de item, valor de nota, tomador nem chave de acesso; só código do catálogo, contagem, número, série e data da nota |
| Recado da IA com promessa fiscal errada | Orientação errada ao cliente | A guarda da 017 recusa número e marcador desconhecido; a pessoa revisa e confirma; o texto fixo do protótipo sobre 2026 não entra (decisão 7) |
| `pdfmake` não roda no worker (módulo ESM, remoção de tipos) ou estoura memória | A feature não fecha | Passo 0 é um spike com go ou no-go antes do resto; se falhar, a opção A (rota) ou outra biblioteca entra sem mudar o contrato |
| Geração disputa CPU com a análise (8 laços da 004) | A fila de análise atrasa | Só 2 consumidores (`RELATORIO_CONCORRENCIA`), tempo máximo de 45 s por PDF, teto de 200 notas no anexo; se doer, o consumidor sobe como serviço próprio no Railway sem mudar código |
| Logo grande, em SVG ou ilegível | PDF feio ou lento | PNG e JPG até 1 MB entram; SVG e arquivo ilegível saem **com aviso visível** na prévia e o cabeçalho usa as iniciais na cor da marca |
| Cor da marca sem contraste (amarelo claro, branco) | Texto ilegível | `corLegivel` escurece a cor até contraste de 4,5 para 1 com o branco; teste com cores extremas |
| Rascunho velho com número desatualizado | Relatório com dado antigo | Rascunho vence em 24 h (`RASCUNHO_VENCIDO`): gerar exige refazer |
| URL assinada vazada | Acesso ao PDF | 60 s de validade, gerada só depois da trilha, nunca em log; o PDF não tem dado pessoal por construção |
| Pedido de mudança nas specs 004 e 017 não aprovado | Linha do protótipo sem dado | Cada pedido tem comportamento seguro (ver "Decisões para o Alberto") |
| Soma das contagens do placar não fecha (nota com pendência corrigida e ignorada) | Número que "não bate" | O relatório mostra cada contagem sozinha, nunca soma nem escreve "=" |

### Segurança e LGPD

- **Que dado o relatório toca:**

| Dado | Vem de | Entra no PDF? |
|---|---|---|
| Nome fantasia (ou nome) do escritório, logo e cor da marca | `escritorio` (001) | Sim |
| Razão social e CNPJ do cliente | `cliente` (001) | Sim, exceto nome de pessoa (ver abaixo) |
| Contagens, percentuais e valor em jogo | `Placar` (004) | Sim |
| Título e orientação da causa, número de notas | `Causa` (004), só `exemplo.titulo` e `exemplo.orientacao` | Sim |
| Número, série, modelo, data de emissão e pior severidade da nota | `NotaAnalisada` (004) | Só no anexo |
| Intervalo de numeração e competência sem nota | `NotaFaltando` (004) | Sim |
| Recado | IA (017) ou digitado pela pessoa | Sim |
| CPF, tomador, destinatário, descrição de item, NCM, NBS, valor da nota, chave de acesso, XML, memória de cálculo, nome da pessoa que gerou | — | **Nunca** |

- **Nome de pessoa física.** A razão social de MEI e de empresário individual traz o nome da pessoa (001). O relatório trata como dado pessoal:
  - cliente com `regime = mei`, ou razão social que termina em 11 dígitos (CPF), aparece só como "Cliente CNPJ 12.345.678/0001-90";
  - empresário individual que o Conforma não consegue distinguir pelo cadastro continua com a razão social; esse risco residual está na decisão 6 e a prévia mostra o nome para a pessoa conferir antes de gerar;
  - o PDF não leva o nome de quem o gerou nem o do responsável pelo cliente.
- **Base legal:** execução de contrato e obrigação legal do escritório (art. 7º, II e V), as mesmas da 000. O relatório é do escritório (controlador); o Conforma é operador.
- **Retenção:** PDF e retrato (`dados`) por 12 meses depois de gerados; depois some o arquivo e o retrato, e fica a linha de controle (cliente, competência, data, quem gerou) até o fim do escritório (008: 90 dias depois do cancelamento). Rascunho não gerado: 7 dias.
- **Quem lê e escreve:**

| Dado | Lê | Escreve |
|---|---|---|
| `relatorio` (sem a coluna `dados`) | dono e analista do escritório | só funções; nenhuma escrita direta |
| `relatorio.dados` (retrato) | só pela função `detalhe_do_relatorio` (dono e analista) e pelo worker | só funções |
| Bucket `relatorios` | ninguém direto; a pessoa recebe URL assinada de 60 s | só o `service_role` (worker, e a rota de exclusão) |

- **IA:** o recado usa a 017 como está. O pedido leva só `codigo`, `titulo`, `orientacao` (do catálogo), marcadores e o tom; `descricaoProduto` vai sempre nulo. Nome do cliente e do escritório, contagens, valor e mês vão como marcadores e são preenchidos depois pelo Conforma. A IA nunca vê CPF, nome de pessoa, XML nem número.
- **Log:** guarda id do relatório, id do escritório, situação, duração, tamanho, páginas e motivo da falha. Nunca o retrato, o recado, o nome do cliente nem a URL assinada.
- **Trilha (`evento_auditoria`):** `relatorio.criado`, `relatorio.recado_editado`, `relatorio.gerado`, `relatorio.baixado`, `relatorio.apagado`, só com ids, competência e linguagem. Nunca o texto do recado nem valor.

## Fase 1 — Spec  [PORTÃO 1: Alberto aprova]

### Objetivo

Que o escritório monte, revise e baixe em PDF, com a própria marca, o relatório de conformidade de um cliente em uma competência, com os números exatos da 004, sem dado pessoal e sem mostrar como certa nota que não foi conferida.

### Escopo (dentro)

1. **Retrato** do cliente na competência, lido da 004 com a sessão da pessoa.
2. **Composição única** (`compor`) do texto, dos cartões e dos blocos, usada pela prévia e pelo PDF.
3. **Rascunho** com o recado da IA (017) ou o texto de reserva, edição do recado e confirmação de revisão.
4. **Geração do PDF no worker**, fila `relatorios`, com `pdfmake`, fonte embutida e a marca do escritório.
5. **Guarda do PDF** no bucket privado `relatorios`, URL assinada de 60 s, trilha e retenção de 12 meses.
6. **Dois modos de linguagem** (dono e fiscal) com tabela de textos leigos para os 12 códigos da 004.
7. **API própria** `api/v1/relatorios` (6 rotas) e o contrato `v1-relatorio.ts`.
8. **Tela** Relatórios (prototipada): formulário, prévia, recado, confirmação, estado da geração, baixar e histórico. Página única em `/relatorios`, que aceita `?clienteId=<uuid>&competencia=AAAA-MM` para abrir o formulário já preenchido (ponte da 005). Os dois parâmetros passam por Zod; valor inválido é ignorado e a página abre vazia.
9. **Prova de LGPD**: sonda de texto no PDF, nos metadados, nas tabelas e nos logs.
10. **Consultas do piloto** (guardadas fora do repositório público).

### Não-escopo (fora)

- Gerar em lote para a carteira (decisão 3) e o envio em lote do plano Carteira (008).
- Enviar por e-mail ou WhatsApp, e o link público do relatório (decisão 4). Exige tipo de mensagem novo na 016 e token próprio.
- Relatório da carteira "para uso interno" do protótipo (usa `resumo` e `clientes` da 004). Fica para a 013 ou uma spec própria.
- "Impacto da reforma em 2027" e "DAS × híbrido": 014 e 012.
- Texto fixo do protótipo sobre 2026 ("não há imposto a mais para pagar") sem validação do contador (decisão 7).
- Linha "R$ X de CBS e IBS destacados e conferidos" enquanto a 004 não expuser o número (pedido P1).
- Logo em SVG (as iniciais entram no lugar, com aviso).
- PDF acessível com tags (PDF/UA) e PDF/A.
- Reabrir ou "refazer" um PDF já gerado: gerar de novo é criar outro rascunho.
- Tela de modelos de relatório ou tema por seção.
- Alterar o contrato da 004 ou da 017: só pedidos.

### Conteúdo do relatório

Formato A4 retrato, margem de 40 pt, fonte IBM Plex Sans. Rodapé em toda página: "Conferido com os motores oficiais da Receita Federal" (com a versão do motor quando a 004 a expuser, pedido P2), "Regras Conforma versão X.Y.Z" (do catálogo da 004), "Dados de dd/MM/yyyy às HH:mm" e "Página N de M".

| Bloco | Quando entra | O que mostra | Fonte |
|---|---|---|---|
| Cabeçalho | sempre | Logo (ou iniciais) e nome do escritório na cor da marca; "novembro de 2026"; título; nome e CNPJ do cliente | 001 |
| Faixa de competência em curso | competência ainda não terminou | "Competência em andamento: números até dd/MM/yyyy" | data do retrato |
| Placar | `resumo` | Percentual grande (ex.: "86,2%") e a frase; comparação com o mês anterior quando existe ("Em outubro era 84,0%") | `placar.conformidadeBp`, placar da competência anterior |
| Cartões | `resumo` | "Notas conferidas", "Notas com risco de recusa apontadas" (`porSeveridade.bloqueia.apontadas`), "Correções feitas" (`corrigidas`), "Notas ainda com pendência" (`abertas`) | `placar` |
| Fora da conferência | algum destes é maior que zero | "N notas ainda não puderam ser conferidas automaticamente" (`naoApuradas`), "N notas de antes da reforma ficaram de fora" (`foraDaReforma`), "N notas de 2027 foram conferidas com alíquota simulada" (`simuladas`). Nunca entram no percentual | `placar` |
| Valor em jogo | `valor_em_jogo` e `valorEmJogo` maior que zero | "R$ 1.234,56 em diferença de imposto apontada e ainda aberta" com a explicação "só o que dá para medir em reais; erros de classificação e de arquivo não entram". Com `valorEmJogo2027` não nulo, uma linha "Projeção para 2027: R$ X (parcial e simulada: considera só base e desconto)". Com `simuladas` maior que zero, nota de rodapé "notas de 2027 usam alíquota simulada" | `placar` |
| Pendências | `pendencias` | Até 10 causas, ordenadas por severidade e depois por valor: quantidade de notas, título, como corrigir, severidade em texto (nunca só cor), valor quando houver. Depois "e mais N causas". Causa simulada leva o rótulo "simulado" | `GET /causas` |
| Nota faltando | `pendencias` e há aviso aberto | "Falta a nota de número 18.201 (NF-e, série 1)" ou "Sem nota emitida em outubro de 2026", até 20 avisos e "e mais N" | `GET /analise/faltando` |
| Recado | recado não vazio | Caixa com o texto revisado e a assinatura do **escritório** (nunca de uma pessoa) | 017 ou pessoa |
| Anexo de notas | `anexo_de_notas` | Tabela: modelo, número, série, data de emissão, situação ("pendência aberta") e pior severidade, das notas com pendência aberta, até 200 e "e mais N". Sem valor, sem chave | `GET /notas?comPendenciaAberta=sim` |

**Linguagem para o dono**, textos fixos (nenhum tem algarismo; código novo da 004 sem linha aqui cai no texto do catálogo, nunca em branco, e o teste de cobertura avisa):

| Código | Título | Como corrigir |
|---|---|---|
| `xml_fora_do_leiaute` | Arquivo da nota fora do padrão | O arquivo não segue o formato oficial. Peça ao emissor o arquivo original, sem alterações do sistema |
| `grupo_ibscbs_ausente` | Nota sem os campos do novo imposto | A nota saiu sem as informações de CBS e IBS. O cadastro do produto ou do serviço no sistema precisa ser completado |
| `classificacao_incompativel` | Produto ou serviço com a classificação do imposto errada | O cadastro tem uma classificação que a Receita não aceita para este item. O escritório indica a correta |
| `indicador_incompativel` | Tipo de operação do serviço não confere | O tipo de operação escolhido no cadastro do serviço não serve para ele |
| `local_incidencia_diferente` | Imposto lançado para a cidade errada | O município usado no imposto não é o que as regras indicam. Confira o endereço da nota |
| `base_diferente` | Valor sobre o qual o imposto é calculado está errado | O sistema monta a base de forma diferente da Receita. A regra de montagem precisa ser ajustada |
| `desconto_fora_da_base` | Desconto lançado do jeito errado | O desconto não foi abatido do valor que paga imposto. Configure o sistema para abater |
| `ibs_esfera_errada` | Imposto dividido errado entre estado e município | O sistema inverteu as partes do estado e do município. O cadastro de município e estado precisa ser revisto |
| `ibs_diferente` | IBS do item diferente do cálculo oficial | A alíquota ou a classificação do item no sistema está diferente da oficial |
| `cbs_diferente` | CBS do item diferente do cálculo oficial | A alíquota ou a classificação do item no sistema está diferente da oficial |
| `arredondamento_um_centavo` | Diferença de um centavo no arredondamento | O sistema arredonda de um jeito diferente do oficial. Aparece na fiscalização, mas o valor é mínimo |
| `total_nao_fecha` | Total da nota não bate com a soma dos itens | Pode causar rejeição da nota pela Sefaz. O sistema soma o total de um jeito diferente da soma dos itens |

**Linguagem para o fiscal:** título e orientação do catálogo (`Causa.exemplo.titulo` e `exemplo.orientacao`), o código entre colchetes e a severidade do catálogo ("bloqueia", "corrigir", "revisar"). Nada de `oQueEstaErrado` nem de `impacto` com valor: ficam na 006, ligados a uma nota.

**Recado (017).** O pedido usa o tipo `recado_relatorio` (pedido P4, aceito). `obrigatorios` = `{cliente}` e `{escritorio}`; um `FatoParaIA` por causa das três primeiras (código, título, orientação, `campos: []`, marcador `{notas_1}` etc., `descricaoProduto: null`); marcadores gerais `{mes}` (tipo `codigo`, "novembro de 2026"), `{valor_em_jogo}` (dinheiro, só se maior que zero). Não há marcador de percentual: o percentual de conformidade nunca vai ao pedido. `redigirComGuardas` devolve texto com `origem` `ia` ou `reserva`; a tela mostra "Texto sugerido" ou "Texto padrão". Se a pessoa edita, a origem vira `editado`.

### Casos de borda

| Caso | O que acontece |
|---|---|
| `conformidadeBp` nulo (nenhuma nota conferida) | 422 `SEM_NOTAS_CONFERIDAS`; a tela explica |
| `semAnalise` maior que zero | 422 `ANALISE_EM_ANDAMENTO`; a tela diz quantas e sugere tentar daqui a pouco (a análise leva minutos) |
| Competência futura | 422 `COMPETENCIA_FUTURA` |
| Cliente `pausado` ou `arquivado` | 422 `CLIENTE_INATIVO` ao criar |
| Competência em curso | Gera, com a faixa "números até dd/MM/yyyy" |
| Mês anterior sem nota conferida | Placar sem comparação; nenhuma frase de comparação |
| Cliente sem causa aberta | A seção de pendências mostra "Nenhuma pendência aberta nesta competência" (só quando `abertas` é zero; se `abertas` é maior que zero e a lista veio vazia, o rascunho falha com `ERRO_INTERNO` em vez de mostrar "nenhuma") |
| Mais de 10 causas | As 10 primeiras e "e mais N causas" |
| Logo SVG, ilegível ou acima de 1 MB | Iniciais na cor da marca; aviso `logo_omitido` na prévia, com o motivo; não bloqueia |
| Cor da marca ausente | Azul-padrão do protótipo (`#1D3A6E`) |
| Cor da marca sem contraste | `corLegivel` escurece |
| Razão social de MEI ou com CPF no fim | Só "Cliente CNPJ …"; aviso `nome_ocultado` na prévia |
| Recado vazio | Bloco omitido; gerar continua permitido (a confirmação de revisão vale mesmo assim) |
| Recado digitado com CPF, e-mail ou telefone | 422 `RECADO_COM_DADO_PESSOAL`; nada é gravado |
| IA desligada, sem chave, acima do teto ou fora do ar | Texto de reserva, rótulo "Texto padrão"; o relatório nunca espera a IA além dos 15 s da 017 |
| Dois cliques em "Gerar" ou mensagem repetida | Uma geração só: o segundo pedido devolve o estado atual |
| Conta suspensa depois do rascunho | `gerar` responde 422 `CONTA_SUSPENSA`; se já estava na fila, o worker marca `falhou` com `conta_sem_acesso`. Baixar PDF já pronto continua funcionando (exportação liberada, 008) |
| Rascunho com mais de 24 h | `gerar` responde 422 `RASCUNHO_VENCIDO`; a pessoa apaga e refaz |
| Já existe rascunho ou geração em andamento do mesmo cliente, competência e linguagem | `POST /relatorios` devolve o existente (200), sem nova chamada à IA |
| Armazenamento fora do ar | `ErroTemporario` com espera de 30, 60, 120, 240 e 480 s; depois `falhou` (`armazenamento`) |
| PDF acima de 5 MB | `falhou` (`pdf_grande_demais`) e alerta no log, sem conteúdo |

### Execução

1. **Criar o rascunho** (rota, com a sessão da pessoa):
   1. valida o corpo (Zod estrito) e o cliente (da pessoa, `ativo`, competência não futura);
   2. lê a 004 por `FonteDaAnalise`: placar da competência e da anterior, causas abertas do cliente, nota faltando aberta e, se houver `anexo_de_notas`, as notas com pendência aberta;
   3. recusa `SEM_NOTAS_CONFERIDAS` e `ANALISE_EM_ANDAMENTO`;
   4. monta o retrato (`montarDados`), com Zod estrito e o nome do cliente tratado;
   5. pede o recado à 017 (`redigirComGuardas`, no máximo uma chamada);
   6. grava o rascunho por `criar_rascunho_do_relatorio`, que também escreve a trilha.
2. **Editar o recado** (`PATCH`): varre CPF, e-mail e telefone, grava, trilha. Só em `rascunho`.
3. **Gerar** (`POST .../gerar`, com `recadoRevisado: true`): confere conta ativa, rascunho de até 24 h e a situação; `pedir_geracao_do_relatorio` muda para `na_fila` e envia `{ relatorioId, escritorioId, idRequisicao }` à fila `relatorios` na mesma transação. Responde 202.
4. **Consumidor** (`apps/worker/src/relatorio/`), com 2 laços (`RELATORIO_CONCORRENCIA`), visibilidade de 90 s e tempo máximo de 45 s por PDF:
   1. `contexto_do_relatorio` (retrato, marca, situação da conta); relatório que não está `na_fila` é confirmado e ignorado;
   2. conta sem `podeEscrever`: `falhou` (`conta_sem_acesso`);
   3. `iniciar_relatorio` (`na_fila` para `gerando`; um `gerando` parado há mais de 10 minutos pode ser retomado);
   4. lê o logo no bucket `marcas` (PNG ou JPG até 1 MB; senão, omite e registra `logo_omitido` no retrato de saída);
   5. `GeradorDePdf.gerar` (pdfmake) sobre `compor(dados)`;
   6. grava `relatorios/<escritorio>/<cliente>/<relatorio>.pdf` com `upsert`, o que torna a repetição inofensiva;
   7. `concluir_relatorio` (`pronto`, tamanho, páginas, duração) com trilha `relatorio.gerado`.
5. **Falhas:** erro de armazenamento volta com `ErroTemporario`; erro ao montar o PDF, PDF grande demais ou logo que derruba a biblioteca viram `falhou` com motivo da lista, sem conteúdo. O log do worker nunca leva o retrato.
6. **Baixar** (`GET .../pdf`): `caminho_do_relatorio` confere papel, situação `pronto` e prazo e grava a trilha `relatorio.baixado`; só depois o servidor assina a URL de 60 s (`download` com o nome `relatorio-<cnpj>-<aaaa-mm>.pdf`).
7. **Retenção:** a rotina `limpar_relatorios` (pg_cron, diária, pela fila `rotinas`, nasce desligada como as outras) apaga do bucket e do banco o PDF e o retrato de mais de 12 meses, apaga rascunho de mais de 7 dias e devolve à fila o que ficou `gerando` por mais de 10 minutos.
8. **Fila nova:** `relatorios`. O `pgmq.create`, a lista fechada `privado.fila_conhecida`, a limpeza do arquivo morto das filas e o nome em `FILAS` do worker entram em a base do piloto (commit do coordenador antes das frentes paralelas). A 007 não redefine nenhum deles.

### Segurança da parte

| Parte | Por onde | Proteções |
|---|---|---|
| Telas | `api/v1/relatorios*` | Toda rota por `definirRota`, com papel, limite, Zod `strictObject` e `exigeContaAtiva` (padrão em método que altera). Tabela logo abaixo |
| Leitura da 004 | adaptador `FonteDaAnalise` chama os handlers `GET` da 004 em processo, com um `Request` sintético que leva o cookie da pessoa (sem rede, sem `service_role`) | A autorização, o RLS e os limites são os da 004; nota ou cliente de outro escritório devolve 404. Se o passo 1 mostrar que importar handler de outra rota não funciona no Next, o adaptador troca para `fetch` na mesma origem, sem mudar a porta |
| IA | `redigirComGuardas` (017), só no servidor | Guardas de entrada e de saída, timeout de 15 s e reserva; `descricaoProduto` sempre nulo |
| Worker | fila `relatorios`, mensagem validada por Zod estrito | `service_role` só no worker; tempo máximo por PDF; erro de um relatório não derruba os outros; log sem conteúdo |
| Banco | RLS fechada por padrão; escrita só por função | `GRANT select` por coluna (sem `dados`); funções em `privado` com wrapper `public` `security definer`, `set search_path = ''` e comentário `rpc:` |
| Storage `relatorios` | bucket privado, sem política para `authenticated` | Só o `service_role` lê e grava; a pessoa baixa por URL assinada de 60 s depois da trilha |
| Entrada humana | campo `recado` | Até 1.200 caracteres; texto puro (o PDF não interpreta marcação); varredura de CPF, e-mail e telefone |

| Rota | Papéis | Limite | Conta |
|---|---|---|---|
| `GET /relatorios` e `GET /relatorios/{id}` | dono, analista | `leitura` | — |
| `POST /relatorios` | dono, analista | `escrita` e `relatorio_criar` | ativa |
| `PATCH /relatorios/{id}` | dono, analista | `escrita` | ativa |
| `POST /relatorios/{id}/gerar` | dono, analista | `escrita` e `relatorio_gerar` | ativa |
| `GET /relatorios/{id}/pdf` | dono, analista | `relatorio_baixar` | — (exportação liberada com a conta em só leitura) |
| `DELETE /relatorios/{id}` | dono e analista (rascunho); só dono (relatório gerado) | `escrita` | ativa |

Regras novas em `apps/web/server/limites.ts`:

```ts
// 007 · Relatório do cliente
relatorio_criar: { chave: "escritorio", maximo: 120, janelaSegundos: HORA },  // cada rascunho lê a 004 e pede um texto à IA
relatorio_gerar: { chave: "escritorio", maximo: 60, janelaSegundos: HORA },
relatorio_baixar: { chave: "pessoa", maximo: 30, janelaSegundos: MINUTO },
```

### Critérios de aceite

1. **Número igual ao da 004:** com uma fixture de `ResumoDoCliente`, `Causa` e `NotaFaltando`, todo número e todo percentual do texto extraído do PDF é igual ao da fixture, formatado em pt-BR (`R$ 1.234,56`, `dd/MM/yyyy`, `86,2%`).
2. **Percentual nunca sobe por arredondamento:** `conformidadeBp` 9999 aparece como `99,9%`, nunca `100,0%`; 8620 como `86,2%`; nulo recusa a geração.
3. **Não apurado nunca é certo:** com `naoApuradas`, `semAnalise`, `simuladas` ou `foraDaReforma` maiores que zero, o bloco "Fora da conferência" aparece e nenhum desses entra no percentual; `semAnalise` maior que zero recusa a geração.
4. **Retrato único:** a prévia da tela e o PDF mostram os mesmos textos (teste compara a saída de `compor` com o texto extraído do PDF); mudar o painel depois não muda o PDF.
5. **Recado revisado:** gerar sem `recadoRevisado: true` é 400; a origem (`ia`, `reserva`, `editado`) fica gravada e aparece na tela; recado digitado com CPF é recusado.
6. **Marca:** logo PNG e JPG entram; SVG e logo ilegível saem com aviso e iniciais; cor sem contraste é escurecida até 4,5 para 1; sem cor usa o padrão.
7. **Fonte:** o PDF de teste com "ãõçáéíóúâêôü ÃÕÇ" extrai o texto igual ao enviado (fonte embutida, não a padrão).
8. **Linguagem:** os 12 códigos têm texto leigo e nenhum texto leigo tem código técnico; no modo fiscal o código aparece entre colchetes; código desconhecido usa o texto do catálogo.
9. **Limites do relatório:** 10 causas, 20 avisos de nota faltando e 200 notas no anexo, com "e mais N" correto; uma fixture de 12 causas, 30 avisos e 450 notas gera PDF dentro do tamanho de 5 MB.
10. **Fila e idempotência:** a mesma mensagem duas vezes gera um PDF; `upsert` no mesmo caminho; `gerar` duas vezes devolve o mesmo estado.
11. **Conta:** suspensa recusa criar, editar e gerar (`CONTA_SUSPENSA`), e o download de PDF pronto continua; worker com conta suspensa marca `falhou` (`conta_sem_acesso`).
12. **Papéis:** `leitura` recebe 403 em todas as rotas; analista não apaga relatório gerado; cliente de outro escritório devolve 404.
13. **Armazenamento:** o bucket não aceita leitura nem escrita de `authenticated`; a URL assinada vale 60 s; cada download deixa uma linha na trilha.
14. **Retenção:** relatório de 12 meses e um dia perde arquivo e retrato; rascunho de 8 dias some; `gerando` parado há 11 minutos volta para a fila.
15. **Isolamento:** a pessoa do escritório A não vê relatório, retrato nem arquivo do B.
16. **LGPD:** a sonda (CPF, nome, descrição de item e razão social de MEI fictícios na fixture) não aparece no texto extraído do PDF, nos metadados do PDF, em `relatorio`, na trilha, no log do worker nem no log das rotas.
17. **Rascunho vencido:** com mais de 24 h, `gerar` responde `RASCUNHO_VENCIDO`.
18. **Desempenho (metas):** o teste de desempenho registra tempo, tamanho e memória do maior caso e do ciclo de 20 PDFs; os resultados entram em "O que foi medido" antes do merge.
19. **Contrato:** `contrato.test.ts` percorre toda rota nova e confere `definirRota`, papel, limite e Zod estrito.
20. **Tela:** axe sem violação, foco visível, alvos de 44 px, severidade nunca só por cor, estados de carregando, vazio, erro e "gerando" (com `aria-live`).

### Contratos congelados

**Domínio** (`packages/dominio/src/relatorio/`, `@conforma/dominio/relatorio`, puro: sem pdfmake, sem relógio, sem env)

```ts
import type { Decimal } from "@conforma/dominio/motor";
import type { CodigoDePendencia, Severidade } from "@conforma/dominio/analise";

export const VERSAO_DO_MODELO = 1;                 // muda quando o desenho do relatório muda
export const TETO_DE_CAUSAS = 10;
export const TETO_DE_AVISOS_DE_FALTA = 20;
export const TETO_DE_NOTAS_NO_ANEXO = 200;
export const TAMANHO_MAXIMO_DO_RECADO = 1200;
export const VALIDADE_DO_RASCUNHO_HORAS = 24;
export const COR_PADRAO_DA_MARCA = "#1D3A6E";

export type Linguagem = "dono" | "fiscal";
export type SecaoDoRelatorio = "resumo" | "valor_em_jogo" | "pendencias" | "anexo_de_notas";
export type OrigemDoRecado = "ia" | "reserva" | "editado";
export type AvisoDoRelatorio =
  | "competencia_em_andamento" | "projecao_2027_parcial" | "logo_omitido" | "nome_ocultado" | "tem_simuladas";

/** O retrato: só isto é gravado e só isto chega ao PDF. Nunca CPF, tomador, descrição, NCM, NBS nem valor de nota. */
export type DadosDoRelatorio = {
  versaoDoModelo: number;
  retratoEm: string;                               // ISO, hora do servidor
  competencia: string;                             // yyyy-MM
  linguagem: Linguagem;
  secoes: SecaoDoRelatorio[];
  escritorio: { nome: string; corHex: string; logoCaminho: string | null };
  cliente: { nome: string | null; cnpj: string; nomeOcultado: boolean };
  placar: {
    notasConferidas: number; conformidadeBp: number; abertas: number; corrigidas: number; ignoradas: number;
    bloqueiamApontadas: number; naoApuradas: number; simuladas: number; foraDaReforma: number;
    valorEmJogo: Decimal; valorEmJogo2027: Decimal | null;
    valorConferido: Decimal | null;                // só com o pedido P1; nulo omite a linha
  };
  anterior: { competencia: string; conformidadeBp: number } | null;
  causas: { codigo: CodigoDePendencia; severidade: Severidade; simulado: boolean; notasAbertas: number;
            valorEmJogo: Decimal | null; titulo: string; orientacao: string }[];   // título e orientação do catálogo (004)
  causasRestantes: number;
  faltando: { tipo: "numeracao" | "cliente_sem_nota"; modelo: "nfe" | "nfce" | null; serie: string | null;
              numeroDe: string | null; numeroAte: string | null; competencia: string | null }[];
  faltandoRestantes: number;
  notas: { modelo: "nfe" | "nfce" | "nfse"; numero: string; serie: string | null; emitidaEm: string;
           piorSeveridade: Severidade | null }[];
  notasRestantes: number;
  recado: { texto: string; origem: OrigemDoRecado } | null;
  versoes: { regras: string; motor: string | null };   // motor nulo até o pedido P2
  avisos: AvisoDoRelatorio[];
};

export type RecusaDoRelatorio =
  | "SEM_NOTAS_CONFERIDAS" | "ANALISE_EM_ANDAMENTO" | "COMPETENCIA_FUTURA";

// Funções puras
export function montarDados(f: FonteLida, o: OpcoesDoRelatorio): DadosDoRelatorio | { recusa: RecusaDoRelatorio; detalhe?: number };
export function dadosValidos(entrada: unknown): DadosDoRelatorio;      // Zod estrito; campo fora da lista lança erro
export function compor(d: DadosDoRelatorio): Composicao;               // textos, cartões e blocos; a tela e o PDF só desenham
export function nomeDoClienteNoRelatorio(c: { razaoSocial: string; nomeFantasia: string | null;
                                              regime: "regular" | "simples" | "mei"; cnpj: string }): { nome: string | null; ocultado: boolean };
export function corLegivel(hex: string | null): string;                // contraste mínimo de 4,5 para 1 com o branco
export function textoDaCausa(c: { codigo: string; titulo: string; orientacao: string }, l: Linguagem): { titulo: string; comoCorrigir: string };
export function recadoComDadoPessoal(texto: string): boolean;          // CPF, e-mail e telefone
export function formatarDinheiro(d: Decimal): string;                  // "R$ 1.234,56", em BigInt, sem number
export function formatarData(iso: string): string;                     // "dd/MM/yyyy"
export function formatarCompetencia(c: string): string;                // "novembro de 2026"
export function formatarConformidade(bp: number | null): string;       // "86,2%", sempre truncado, nunca 100,0% com pendência
export function pedidoDoRecado(d: DadosDoRelatorio): PedidoDeTexto;    // para a 017, com marcadores e sem número
export function valoresDoRecado(d: DadosDoRelatorio): Record<Marcador, ValorMarcador>;
```

**Portas**

```ts
// web: apps/web/server/relatorio/portas.ts
interface FonteDaAnalise {                         // lê pelo contrato da 004, com a sessão da pessoa
  placar(ctx: Contexto, clienteId: string, competencia: string): Promise<ResumoDoCliente>;
  causasAbertas(ctx: Contexto, clienteId: string, competencia: string): Promise<Causa[]>;
  faltando(ctx: Contexto, clienteId: string): Promise<NotaFaltando[]>;
  notasComPendencia(ctx: Contexto, clienteId: string, competencia: string, limite: number): Promise<{ itens: NotaAnalisada[]; total: number }>;
  catalogo(ctx: Contexto): Promise<{ versaoRegras: string }>;
}
interface RepositorioDeRelatorios { /* criar, editarRecado, pedirGeracao, detalhe, caminhoParaBaixar, apagar, listar */ }
interface ArmazenamentoDeRelatorios { urlAssinada(caminho: string, segundos: 60): Promise<string>; apagar(caminho: string): Promise<void> }
// worker: apps/worker/src/relatorio/portas.ts
interface GeradorDePdf { gerar(c: Composicao, marca: { corHex: string; logo: { bytes: Uint8Array; tipo: "png" | "jpg" } | null; nome: string }):
                         Promise<{ bytes: Uint8Array; paginas: number }> }
```

**Banco** (migrações `20261127400000_relatorio_*.sql`; RLS ligada; `GRANT select` por coluna sem `dados`)

```sql
create type public.situacao_relatorio as enum ('rascunho', 'na_fila', 'gerando', 'pronto', 'falhou');

relatorio (id uuid pk, escritorio_id uuid not null, cliente_id uuid not null, competencia date not null,
           linguagem text check (linguagem in ('dono', 'fiscal')),
           secoes text[] not null check (secoes <@ array['resumo','valor_em_jogo','pendencias','anexo_de_notas'] and 'resumo' = any (secoes)),
           situacao situacao_relatorio not null default 'rascunho', motivo_falha text null,
           dados jsonb not null check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 262144),
           recado text null check (char_length(recado) <= 1200),
           recado_origem text null check (recado_origem in ('ia', 'reserva', 'editado')),
           versao_regras text not null, versao_modelo int not null,
           arquivo_caminho text null, tamanho_bytes int null, paginas int null, duracao_ms int null,
           criado_por uuid not null, criado_em timestamptz not null, atualizado_em timestamptz not null,
           iniciado_em timestamptz null, gerado_em timestamptz null, apagado_em timestamptz null,
           foreign key (escritorio_id, cliente_id) references cliente (escritorio_id, id))
-- índice único parcial: (escritorio_id, cliente_id, competencia, linguagem) onde situacao in ('rascunho','na_fila','gerando')
```

- Bucket privado `relatorios`, caminho `<escritorio_id>/<cliente_id>/<relatorio_id>.pdf`, sem política para `authenticated`.
- Fila `relatorios` e `privado.fila_conhecida`: já vêm na base do piloto.
- A referência `(escritorio_id, id)` em `cliente` depende de a 001 ter essa chave composta; se não tiver, a 007 cria `cliente_escritorio_id_unico` em arquivo próprio (ponto de contato).

| Função pública | Quem executa | Comentário |
|---|---|---|
| `criar_rascunho_do_relatorio(p_cliente, p_competencia, p_linguagem, p_secoes, p_dados, p_recado, p_recado_origem, p_versao_regras)` | `authenticated` (dono, analista) | `rpc:` confere papel e conta, cliente da pessoa e `ativo`; devolve o existente se houver; trilha `relatorio.criado` |
| `editar_recado_do_relatorio(p_relatorio, p_recado)` | `authenticated` (dono, analista) | `rpc:` só em `rascunho`; marca `recado_origem = 'editado'`; trilha |
| `pedir_geracao_do_relatorio(p_relatorio, p_id_requisicao)` | `authenticated` (dono, analista) | `rpc:` confere conta, rascunho de até 24 h; muda para `na_fila` e enfileira na mesma transação; idempotente |
| `detalhe_do_relatorio(p_relatorio)` | `authenticated` (dono, analista) | `rpc:` devolve linha e retrato; nulo se não for visível |
| `caminho_do_relatorio(p_relatorio)` | `authenticated` (dono, analista) | `rpc:` só `pronto` e não apagado; grava a trilha `relatorio.baixado` antes de devolver o caminho |
| `apagar_relatorio(p_relatorio)` | `authenticated` | `rpc:` rascunho: dono e analista; gerado: só dono; devolve o caminho a apagar no Storage; trilha |
| `contexto_do_relatorio(p_relatorio)`, `iniciar_relatorio`, `concluir_relatorio`, `falhar_relatorio` | só `service_role` | o que o worker lê e grava; idempotentes; `concluir` grava `relatorio.gerado` na trilha |
| `limpar_relatorios(p_limite)` | só `service_role` | a retenção e o desencalhe |

**API** (contrato em `apps/web/shared/contratos/v1-relatorio.ts`; `v1.ts`, `v1-analise.ts` e `v1-ia.ts` não mudam)

```ts
import { z } from "zod";
import type { DadosDoRelatorio, Linguagem, SecaoDoRelatorio, OrigemDoRecado, AvisoDoRelatorio } from "@conforma/dominio/relatorio";

export const LINGUAGENS = ["dono", "fiscal"] as const;
export const SECOES_DO_RELATORIO = ["resumo", "valor_em_jogo", "pendencias", "anexo_de_notas"] as const;
export const SITUACOES_DO_RELATORIO = ["rascunho", "na_fila", "gerando", "pronto", "falhou"] as const;
export const MOTIVOS_DE_FALHA_DO_RELATORIO = [
  "conta_sem_acesso", "erro_ao_montar", "pdf_grande_demais", "armazenamento", "tempo_esgotado",
] as const;
export const MOTIVOS_DE_REGRA_DO_RELATORIO = [
  "SEM_NOTAS_CONFERIDAS", "ANALISE_EM_ANDAMENTO", "COMPETENCIA_FUTURA", "CLIENTE_INATIVO",
  "RASCUNHO_VENCIDO", "RECADO_COM_DADO_PESSOAL", "SITUACAO_INVALIDA",
] as const;

const competencia = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const criarRelatorioEntrada = z.strictObject({
  clienteId: z.uuid(),
  competencia,
  linguagem: z.enum(LINGUAGENS).default("dono"),
  secoes: z.array(z.enum(SECOES_DO_RELATORIO)).min(1).max(4).default(["resumo", "valor_em_jogo", "pendencias"])
    .refine((s) => s.includes("resumo") && new Set(s).size === s.length),
});
export const editarRelatorioEntrada = z.strictObject({ recado: z.string().max(1200) });   // "" remove o recado
export const gerarRelatorioEntrada = z.strictObject({ recadoRevisado: z.literal(true) });
export const listarRelatoriosConsulta = z.strictObject({
  clienteId: z.uuid().optional(), competencia: competencia.optional(),
  situacao: z.enum(SITUACOES_DO_RELATORIO).optional(),
  pagina: z.coerce.number().int().min(1).default(1), porPagina: z.coerce.number().int().min(1).max(50).default(20),
});

export type RelatorioResumo = {
  id: string; clienteId: string; clienteNome: string | null;     // nulo quando o nome é ocultado
  competencia: string; linguagem: Linguagem; secoes: SecaoDoRelatorio[];
  situacao: (typeof SITUACOES_DO_RELATORIO)[number]; motivoFalha: (typeof MOTIVOS_DE_FALHA_DO_RELATORIO)[number] | null;
  recadoOrigem: OrigemDoRecado | null; tamanhoBytes: number | null; paginas: number | null;
  criadoEm: string; geradoEm: string | null; venceEm: string;     // rascunho: criadoEm + 24 h; gerado: geradoEm + 12 meses
};
export type RelatorioDetalhe = RelatorioResumo & { dados: DadosDoRelatorio; recado: string | null; avisos: AvisoDoRelatorio[] };
export type UrlDoRelatorio = { url: string; expiraEm: string; nomeDoArquivo: string };

export const ROTAS_V1_RELATORIO = {
  relatorios: "/api/v1/relatorios",                                       // GET listarRelatoriosConsulta → lista de RelatorioResumo · POST criarRelatorioEntrada → 201 RelatorioDetalhe (200 se já existia)
  relatorio: (id: string) => `/api/v1/relatorios/${id}`,                  // GET → RelatorioDetalhe · PATCH editarRelatorioEntrada → RelatorioDetalhe · DELETE → 200 { apagado: true }
  gerar: (id: string) => `/api/v1/relatorios/${id}/gerar`,                // POST gerarRelatorioEntrada → 202 RelatorioResumo
  pdf: (id: string) => `/api/v1/relatorios/${id}/pdf`,                    // GET → UrlDoRelatorio
} as const;
```

- Recusa de regra de negócio é 422 `REGRA_DE_NEGOCIO` com `detalhes: [{ campo, codigo }]` de `MOTIVOS_DE_REGRA_DO_RELATORIO`; `ANALISE_EM_ANDAMENTO` leva a contagem em `detalhes`. Conta suspensa devolve `CONTA_SUSPENSA` (008). Relatório ou cliente de outro escritório devolve 404. Lista usa o envelope `RespostaLista<T>`.
- Valores em reais saem como `Decimal` em texto; a tela formata. Datas saem em ISO.

**Worker** (`apps/worker/src/relatorio/`)

```ts
const esquemaDoRelatorio = z.strictObject({ relatorioId: z.uuid(), escritorioId: z.uuid(), idRequisicao: z.string().max(100) });
// fila: `relatorios` · rotina (fila `rotinas`): "limpar_relatorios" · ambiente: RELATORIO_CONCORRENCIA (padrão 2); nenhuma chave nova de terceiros
```

### Testes esperados

- **Domínio** (`packages/dominio/src/relatorio`):
  - `formatarDinheiro` (BigInt, zeros, milhar, valor grande), `formatarData`, `formatarCompetencia`, `formatarConformidade` (8620, 9999, 10000 com pendência, 0, nulo);
  - `nomeDoClienteNoRelatorio`: MEI, razão social com CPF no fim, empresário individual sem CPF, nome fantasia;
  - `corLegivel` com branco, amarelo `#FFFF00`, preto, hex inválido, nulo;
  - `textoDaCausa`: os 12 códigos nos dois modos, código desconhecido, nenhum texto leigo com código técnico;
  - `recadoComDadoPessoal`: CPF com e sem máscara, e-mail, telefone com e sem +55; CNPJ do cliente não conta como pessoal;
  - `montarDados`: os tetos de causas, avisos e notas e o "e mais N"; `semAnalise`, conformidade nula, competência futura; comparação com o mês anterior; simuladas e projeção; campo fora da lista é recusado por `dadosValidos`;
  - `compor`: os mesmos números da fixture; nenhum bloco de "Fora da conferência" some quando há contagem;
  - `pedidoDoRecado`: nenhum dígito no pedido, `descricaoProduto` nulo, marcadores todos com valor em `valoresDoRecado`.
- **Spike e adaptador do PDF** (`apps/worker/src/relatorio/`):
  - PDF com acentos, logo PNG e JPG, cor extrema, 200 linhas de anexo, 10 causas;
  - `pdfjs-dist` extrai o texto e o teste compara com `compor`; metadados sem dado pessoal;
  - SVG, logo corrompido e logo grande viram `logo_omitido`, sem derrubar;
  - desempenho: tempo, tamanho e memória do maior caso e de 20 PDFs seguidos.
- **Worker:** mensagem repetida gera um PDF; relatório que não está `na_fila` é ignorado; conta suspensa marca `falhou`; armazenamento fora do ar volta com espera; `gerando` parado é retomado; sonda de log.
- **Rotas:** papel (`leitura` recebe 403; analista não apaga gerado), limites novos, Zod estrito (campo extra é 400), `recadoRevisado` ausente é 400, conta suspensa, 404 entre escritórios, rascunho existente devolvido, rascunho vencido, `contrato.test.ts` cobrindo as rotas.
- **Fonte da análise:** adaptador contra os handlers da 004 (ou fixtures, enquanto a 004 não estiver na `main`) e erro da 004 virando erro de rota sem vazar detalhe.
- **Recado:** IA desligada, fora do ar e acima do teto caem na reserva e a rota responde 201 mesmo assim; origem gravada.
- **pgTAP** (faixa 75 a 79):
  - `75_relatorio_isolamento`: A não vê rascunho, retrato, arquivo nem trilha do B, nas quatro operações;
  - `76_relatorio_papeis_e_grants`: `leitura` não lê nem escreve; nenhuma escrita direta; `dados` fora do `select`; `rpc:` no comentário das funções de `authenticated`; `service_role` só nas funções do worker;
  - `77_relatorio_estados`: `rascunho` para `na_fila` para `gerando` para `pronto` ou `falhou`; transição inválida recusada; índice único parcial; `pedir_geracao` idempotente e atômico com a fila; rascunho de mais de 24 h recusado; conta suspensa;
  - `78_relatorio_storage_e_trilha`: bucket privado sem política para `authenticated`; `caminho_do_relatorio` grava a trilha antes de devolver; trilha sem texto nem valor;
  - `79_relatorio_retencao`: `limpar_relatorios` com 12 meses, 7 dias e 10 minutos; só apaga o que é do prazo.
- **Integração (CI, com o PDF de verdade):** a sonda de LGPD completa e o maior caso.
- **e2e** (pela API e pela tela): criar rascunho, editar o recado, gerar, esperar `pronto`, baixar, abrir o PDF e conferir percentual e nome do cliente; conta suspensa; `leitura` sem acesso.

### Fronteira de arquivos

- **Escreve:**
  - `packages/dominio/src/relatorio/**`
  - `apps/worker/src/relatorio/**` (inclui `fontes/`, com a licença OFL)
  - `apps/web/shared/contratos/v1-relatorio.ts`
  - `apps/web/server/relatorio/**` (portas, serviço, `FonteDaAnalise`, dependências reais, como em `server/plano`)
  - `apps/web/adapters/supabase/armazenamento-relatorios.ts` e `repositorio-relatorios.ts`
  - `apps/web/app/api/v1/relatorios/**`
  - `apps/web/features/relatorio/**` e `apps/web/app/(logado)/relatorios/**`
  - `supabase/migrations/20261127400000_relatorio_*.sql` e `supabase/testes/75_*` a `79_*`
  - `e2e/relatorio-*.spec.ts`
- **Pontos de contato pequenos, listados no PR:**
  - as três regras novas de `apps/web/server/limites.ts` já entram em a base do piloto (commit do coordenador antes das frentes paralelas); a 007 não escreve no arquivo;
  - uma linha em `apps/worker/src/modulos.ts` para registrar o módulo (o nome da fila em `FILAS` vem na base do piloto);
  - o tipo `recado_relatorio` em `TipoTexto` e o texto de reserva dele, nos dois tons, em `@conforma/dominio/redacao` (pedido P4);
  - o `href` do item "Relatórios" em `apps/web/shared/ui/menu-lateral.tsx` (a 005 mexe no mesmo arquivo para "Painel" e "Notas": quem entrar depois resolve o conflito, são itens separados);
  - uma linha em `.env.example` (`RELATORIO_CONCORRENCIA`) e as dependências `pdfmake`, `@types/pdfmake` e `pdfjs-dist` (dev) em `apps/worker/package.json`;
  - eventual `cliente_escritorio_id_unico` (ver "Banco").
- **Não escreve:** `packages/dominio/src/analise/**`, `apps/web/server/analise/**`, `v1-analise.ts` (004); `apps/web/server/{ia,plano,entrada,whatsapp}/**` e `server/redacao.ts` (só importa); `packages/motor-receita/**`; as pastas das telas da 005 e da 006.
- **Ordem com as frentes paralelas:** o primeiro PR da 007 leva `v1-relatorio.ts`, os tipos do domínio, a tabela de textos leigos e as migrações de tabelas, sem lógica. A tela e a API começam com a `FonteFalsa` enquanto o contrato da 004 não está na `main`.

### Decisões para o Alberto

Enquanto a decisão não vem, vale o comportamento seguro da coluna do meio.

| # | Decisão | Comportamento seguro até a resposta (e recomendação) | Responsável | Resposta e data |
|---|---|---|---|---|
| 1 | Retenção do PDF e do retrato: 12 meses; rascunho 7 dias | Vale 12 meses e 7 dias. O PDF não tem dado pessoal e é a prova do trabalho do escritório. Reavaliar no DPA | Alberto | |
| 2 | Quem baixa: dono e analista; `leitura` não | Vale a regra da 000 ("dona e analista"). Alternativa: `leitura` baixa, sem gerar | Alberto | |
| 3 | Geração em lote para a carteira | **Fora do MVP.** Recomendo uma spec própria depois do piloto, junto com o link público e o plano Carteira (008). Motivo: o recado precisa de revisão humana por cliente | Alberto | |
| 4 | Envio ao cliente (e-mail, WhatsApp, link público) | Fora do MVP: o contador baixa e envia. O botão "Enviar por e-mail" do protótipo fica fora da tela. Recomendo spec seguinte com token de link e tipo de mensagem novo na 016 | Alberto | Fora do piloto: o contador baixa e envia; o botão "Enviar por e-mail" sai da tela. Alberto, 25/11/2026 |
| 5 | `semAnalise` maior que zero: recusar ou gerar com aviso | Recusa (`ANALISE_EM_ANDAMENTO`), porque a espera é de minutos e o relatório não mostra número que vai mudar. Recomendo manter | Alberto, com o contador do piloto | |
| 6 | Nome de MEI e de empresário individual | MEI e razão social com CPF no fim saem só com o CNPJ. Empresário individual sem CPF no nome continua com a razão social, e a pessoa vê o nome na prévia. Recomendo uma coluna de natureza jurídica no cadastro automático por CNPJ (001), em outra spec | Alberto | |
| 7 | Texto fixo do protótipo sobre 2026 ("não há imposto a mais para pagar") | **Não entra** até o contador ou o jurídico validar a frase | Alberto, com o contador do piloto | |
| 8 | Textos leigos dos 12 códigos (tabela em "Conteúdo do relatório") | Valem como escritos. O contador do piloto revisa na primeira rodada; trocar texto é mudar `VERSAO_DO_MODELO` | Alberto, com o contador do piloto | |
| 9 | Valor em jogo no relatório do cliente: mostrar por padrão? | Seção `valor_em_jogo` marcada por padrão, e a pessoa desmarca. A 000 pede "vender resultado", e o valor é o que prova o resultado, mas pode assustar | Alberto | |
| 10 | Fonte IBM Plex Sans embutida (licença OFL) | Vale. Alternativa: Roboto, que o `pdfmake` já traz | Alberto | |
| 11 | Logo em SVG | Não entra no MVP: iniciais na cor da marca e aviso. Recomendo converter SVG para PNG no envio do logo (001) em outra spec | Alberto | |
| 12 | Metas de tempo, tamanho e memória (p95 de 5 s e 15 s, 600 KB e 2 MB, 5 MB de teto) | Valem como metas; o spike do passo 0 confirma ou propõe outras antes do resto | Alberto | |

**Pedidos de mudança em contrato de outra spec** (a 007 não altera nada; cada pedido tem comportamento seguro e recomendação):

| # | Spec | Pedido | Motivo | Comportamento seguro até a resposta | Recomendação |
|---|---|---|---|---|---|
| P1 | 004 | Acrescentar `valorConferido: Decimal` ao `Placar`: soma de `vIBS` e `vCBS` declarados nas notas conferidas da competência | A linha "R$ 3.712,40 de CBS e IBS destacados e conferidos" do protótipo aprovado não existe no contrato | A linha não aparece no PDF | Aceitar (acréscimo compatível) |
| P2 | 004 | Acrescentar `versoesDoMotor: { regimeRegular, simplesNacional }[]` (versões distintas das análises atuais do escopo do placar) ao `ResumoDoCliente` | O rodapé do protótipo cita "motor v1.7.2". O contrato só dá a versão por nota (`AnaliseDaNota`) | Rodapé sem a versão do motor, só com a `versaoRegras` do catálogo | Aceitar (acréscimo compatível) |
| P3 | 004 | Esclarecer no texto, sem mudar tipo: (a) `valorEmJogo` inclui pendências simuladas? (b) `competencia` em `GET /causas` filtra pela competência da nota, e `notasAbertas` conta só essa competência? (c) a partição abertas, corrigidas e ignoradas não fecha em `comProblema` (nota com pendência corrigida e ignorada fica fora das duas) | O relatório mostra esses números juntos | (a) nota de rodapé quando `simuladas` é maior que zero; (b) a 007 passa a competência e o teste de integração confere com uma fixture; (c) cada contagem aparece sozinha, sem soma | Registrar a resposta na 004 |
| P4 | 017 | Acrescentar `"recado_relatorio"` a `TipoTexto` e o texto de reserva dele, nos dois tons, em `textoDeReserva` | O texto de reserva de `aviso_cliente` fala de uma pendência de nota; o relatório precisa de um recado sobre o mês | Usa `aviso_cliente` | Aceitar (acréscimo compatível, tamanho XS) |

Respostas do coordenador, 25/11/2026: P1, P2 e P3 aceitos e já escritos na 004. P4 aceito como ponto de contato da 007: a frente acrescenta o tipo e o texto de reserva dele na 017, sem mudar os tipos que já existem.

## Fase 2 — Exploração

Achados da codebase em 24/11/2026:

- **O que já existe e se reaproveita**
  - `definirRota` com `papeis`, `limite`, `corpo`, `consulta`, `parametros` e `exigeContaAtiva`; `limites.ts` (regra nova entra no fim, por spec); `server/plano` e `server/entrada` mostram o desenho de portas, serviço e dependências reais.
  - `redigirComGuardas` (`apps/web/server/redacao.ts`) já aplica configuração, teto, guardas, prazo de 15 s, reserva e preenchimento, e **nunca falha** por causa da IA. A 007 só monta o pedido.
  - `@conforma/dominio/redacao` exporta `PedidoDeTexto`, `Marcador` e `ValorMarcador`. O tipo `recado_relatorio` não existe: o contrato tem `aviso_cliente`, `resumo_manha` e `pedido_notas` (pedido P4).
  - Marca: `escritorio.logo_caminho`, `cor_marca` (`^#[0-9A-Fa-f]{6}$`), bucket `marcas` privado e `urlAssinadaDoLogo`. O logo é PNG, JPG ou SVG sem script, de até 1 MB.
  - Storage privado e URL assinada de 60 s com a trilha antes de assinar: `urlDoXml` (003) é o modelo.
  - Worker: `definirConsumidor`, `ErroTemporario` e as rotinas pela fila `rotinas`; os módulos de cobrança e mensagens mostram o formato de `montar`.
  - O item "Relatórios" já existe no menu lateral, sem `href`.
- **O que falta**
  - A fila `relatorios`: a lista de filas é fechada no banco (`privado.fila_conhecida`) e no worker (`FILAS`).
  - Nenhuma biblioteca de PDF no repositório.
  - O contrato da 004 expõe o placar, as causas, a nota faltando e as notas por rota, mas não o valor conferido nem a versão do motor no placar (pedidos P1 e P2).
- **Para evitar**
  - `@react-pdf/renderer` no worker: o worker roda por remoção de tipos, sem JSX.
  - Ler a 004 no worker com `service_role`: pularia a regra de acesso e o RLS.
  - Dois desenhos de texto (tela e PDF): por isso `compor`.
  - Rota de relatório com `leitura`: a 000 limita a dono e analista.
  - Fonte padrão do PDF: só cobre ANSI.
- **A resolver na implementação**
  - Se importar o handler `GET` de outra rota funciona no Next 16 com `Request` sintético; senão, `fetch` na mesma origem (decisão técnica do passo 4, sem mudar a porta).
  - Se `@types/pdfmake` 0.3.4 cobre a 0.3.15, e se o `pdfmake` carrega bem no worker em ESM.
  - A chave composta `(escritorio_id, id)` em `cliente`.
  - Os caminhos de rota: o app logado fica em `app/(logado)/`, não em `app/(app)/` como cita a 004.

## Fase 3 — Plano + TDD  [PORTÃO 2: aprovado pelo Alberto em 25/11/2026]

| # | Passo | Teste vermelho primeiro | Quem |
|---|---|---|---|
| 0 | **Spike do PDF (go ou no-go):** `pdfmake` 0.3.15 no worker, IBM Plex Sans, PNG e JPG, 200 linhas, extração de texto com `pdfjs-dist`; mede tempo, tamanho e memória (preenche "O que foi medido") | `pdf-acentos.test.ts` (acentos), `desempenho.test.ts` (maior caso e 20 PDFs seguidos) | dev-backend |
| 1 | **Contrato:** tipos do domínio, `v1-relatorio.ts`, tabela de textos leigos e migração das tabelas, sem lógica. Libera a tela | `contrato.test.ts`; cobertura dos 12 códigos; pgTAP 75 e 76 | dev-backend, banco-supabase |
| 2 | **Domínio puro:** formatadores, `nomeDoClienteNoRelatorio`, `corLegivel`, `recadoComDadoPessoal`, `montarDados`, `compor`, `pedidoDoRecado` | as contas e os casos da lista de testes do domínio | dev-backend |
| 3 | **Banco:** funções, bucket, fila `relatorios`, retenção e rotina `limpar_relatorios` | pgTAP 77, 78 e 79 | banco-supabase |
| 4 | **API web:** `FonteDaAnalise`, serviço, recado pela 017, rotas e limites novos | papel, limite, Zod estrito, conta suspensa, 404, rascunho existente, vencido | dev-backend |
| 5 | **Worker:** consumidor com 2 laços, `GeradorDePdf`, armazenamento, rotina de limpeza | idempotência, conta suspensa, retomada, sonda de log, tamanho acima de 5 MB | dev-backend |
| 6 | **Tela** Relatórios: formulário, prévia por `compor`, recado, confirmação, estado da geração, baixar, histórico, `href` do menu | componente e axe; estados de carregando, vazio, erro e gerando | dev-frontend |
| 7 | **Sonda de LGPD no PDF** e revisão de segurança: CPF, nome, descrição de item e razão social de MEI fictícios; texto, metadados, tabelas, logs | a sonda inteira (critério 16) | qa-e2e, seguranca-lgpd |
| 8 | **e2e** pela API e pela tela, com a conta suspensa e o papel `leitura` | o fluxo completo e a matriz de papéis | qa-e2e |
| 9 | **Consultas do piloto** (guardadas fora do repositório público): tempo (p50, p95 e máximo), tamanho e páginas por relatório, maior cliente em causas e em notas no anexo, taxa de falha por motivo, origem do recado (`ia`, `reserva`, `editado`) | rodam contra o banco de teste e devolvem só contagens e medidas | banco-supabase |

Paralelo: 0, 1, 2 e 3 correm juntos; 4 depende de 1, 2, 3 e do contrato da 004 na `main` (antes disso usa `FonteFalsa`); 5 depende de 0, 2 e 3; 6 depende de 1 (e usa `FonteFalsa` até a 4 fechar); 7 depende de 4 e 5; 8 e 9 fecham. As fatias verticais entregáveis, cada uma revisável sozinha, são: (a) contrato, (b) domínio, (c) banco, (d) API, (e) worker com o PDF, (f) tela, (g) provas de LGPD e e2e.

### Dependências

- **004:** o contrato congelado (`v1-analise.ts`, `Placar`, `Causa`, `NotaFaltando`, `NotaAnalisada`) na `main`, mais os pedidos P1 a P3 respondidos (ou o comportamento seguro).
- **017:** `redigirComGuardas`, `PedidoDeTexto` e as guardas, mais o pedido P4.
- **001 e 008:** escritório, marca, papéis, RLS, `definirRota`, `exigeContaAtiva`, situação da conta.
- **003:** o padrão do Storage privado com URL assinada e a infraestrutura de filas (pgmq).
- **Libera:** 012 e 014 (reaproveitam o gerador de PDF, a marca e o retrato), e a spec futura de lote e envio com link (016 e 008).
