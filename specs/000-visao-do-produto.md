# Spec — Conforma · Visão do produto e kickoff

- ID: 000
- Autor (agente): Criador
- Data: 24/11/2026
- Tier: T2 (confirmado no Portão 1)
- Status: aprovada no Portão 1 em 24/11/2026 (visão, layout, T2 e WhatsApp por QR code com número dedicado)
- Revisão: 24/11/2026, com as ideias aprovadas pelo Alberto (notas que chegam sozinhas, resolver com um clique, avisos, ganho do escritório, WhatsApp e IA)

Esta spec cobre o produto inteiro: kickoff, público, escopo do MVP, mapa de features,
arquitetura e telas. Cada feature do mapa ganha a sua própria spec (`001-*.md` em diante), com
contratos congelados e fronteira de arquivos, antes de entrar em código.

---

## Fase 0 — Kickoff

### Contexto

A Receita Federal publicou em 16/11/2026, sob licença MIT, o código da Calculadora de Tributos da
reforma (Portaria Cotec nº 342/2026): motor do regime regular (CBS, IBS e IS), motor do Simples
Nacional e gerador de DANFSe. Em 2027 a CBS entra de verdade e o PIS/Cofins acaba. Escritórios
contábeis respondem pelas notas de dezenas ou centenas de clientes e não têm como conferir, nota a
nota, se o grupo IBS/CBS saiu certo.

O Conforma confere em lote as notas da carteira do escritório com o motor oficial, mostra o que
está errado, quanto isso pesa e como corrigir, e gera o relatório que o escritório entrega ao
cliente. Vendido por mensalidade ao escritório.

### O que a análise dos repositórios mostrou (24/11/2026)

| Achado | Consequência para o produto |
|---|---|
| A instância piloto da Receita responde cálculo sem autenticação, na mesma versão do GitHub | Cálculo sozinho não se vende. O valor está na carteira, na priorização e no relatório |
| A partir de 2027 o motor exige `aliquotasNominais` e devolve `CALCULO_SIMULADO` | O Conforma mantém uma tabela de alíquotas própria, com fonte e data, e mostra "simulado" sempre |
| No Simples o motor não calcula a alíquota efetiva (RBT12, faixa, fator R); ela vem do PGDAS-D | O escritório informa a alíquota efetiva do cliente Simples; o modo assistido não está no código público |
| 19 versões entre maio e novembro; a 1.7.2 mudou arredondamento em centavos (rejeição 1091) | Versão do motor fixada, teste de regressão a cada release e versão gravada em cada análise |
| Modo observabilidade: item a item, sem parar no primeiro erro, com código (`REG-`, `VSN-`), ponteiro do campo e memória de cálculo | É a matéria-prima das pendências |
| Gerador de DANFSe compila para WebAssembly | PDF da NFS-e gerado no navegador, sem o XML sair do computador |

### Perguntas e respostas

1. **De quem é o produto?** Marca nova, produto próprio do Alberto.
2. **Para qual escritório?** Qualquer escritório contábil: NF-e, NFC-e e NFS-e, todos os regimes. (A recomendação era começar pelo nicho de saúde; a escolha foi o mercado aberto. O trade-off está em Riscos.)
3. **Formato do layout?** Protótipo navegável, antes de qualquer código.
4. **Nome provisório?** Conforma.
5. **Como cobra?** Mensalidade por faixa de CNPJs monitorados.

### Abordagens consideradas

**Como as notas chegam**

| Abordagem | A favor | Contra | Decisão |
|---|---|---|---|
| A. Upload de ZIP/XML pelo escritório | Rápido de construir; nenhum segredo de cliente sob nossa guarda | Atrito todo mês; depende do escritório lembrar | **MVP** |
| D. E-mail de entrada do escritório + link de envio para o cliente | A nota chega sem ninguém subir arquivo: muitos emissores já mandam o XML para o "e-mail do contador"; o link acaba com a cobrança de documento por WhatsApp | Serviço de e-mail de entrada; risco de XML falso (resposta: só XML com assinatura digital válida e CNPJ da carteira, o resto em quarentena) | **MVP** |
| B. Captura automática (Ambiente Nacional da NFS-e `GET /DFe/{NSU}`; distribuição de NF-e) | Sem atrito; vira monitoramento contínuo | Exige guardar o certificado A1 de cada cliente (o ADN valida a raiz do CNPJ do certificado) | Fase 2 |
| C. Integração com quem já guarda XML (Qive, ERPs) | Distribuição pronta | Dependência de terceiro e de contrato | Fase 3 |

**Onde o motor roda**

| Abordagem | A favor | Contra | Decisão |
|---|---|---|---|
| Containers próprios a partir da tag oficial | Versão sob controle, sem limite de uso, dado do cliente não sai da nossa infra | Custo de hospedar duas JVMs; acompanhar releases | **Escolhida** |
| Chamar a API piloto pública da Receita | Custo zero | Sem SLA, versão muda sem aviso, XML do cliente vai para ambiente piloto | Descartada |

**Fila de processamento**

| Abordagem | A favor | Contra | Decisão |
|---|---|---|---|
| Supabase Queues (pgmq) | Sem serviço novo; transação junto com o dado | Menos ferramenta de operação que RabbitMQ | **Proposta** (confirmar no Portão 1; o padrão cita RabbitMQ) |
| RabbitMQ | Padrão da casa para assíncrono | Mais um serviço para operar num T2 de uma pessoa | Reavaliar se o volume pedir |

**WhatsApp do escritório** (decisão do Alberto: o escritório conecta o próprio WhatsApp, sempre um número separado do atendimento, só para enviar avisos)

| Abordagem | A favor | Contra | Decisão |
|---|---|---|---|
| A. Conexão por QR code do número de avisos do escritório (Evolution API, uma instância por escritório) | O escritório conecta em 1 minuto, sem conta na Meta e sem aprovar modelo de mensagem | API não oficial: o número pode ser bloqueado pelo WhatsApp. Por isso o número é dedicado e o atendimento do escritório não corre risco | **Proposta para o MVP** (confirmar no Portão 1) |
| B. API oficial do WhatsApp (Cloud API) com o número do escritório | Dentro das regras da Meta, estável | O escritório precisa de conta empresarial na Meta, modelos aprovados e paga por mensagem: é trabalho que o contador não quer | Plano B, se bloqueio virar problema ou um escritório grande pedir |

**IA**

| Abordagem | A favor | Contra | Decisão |
|---|---|---|---|
| IA só para escrever texto e sugerir classificação, com os números vindo sempre do Conforma | Texto claro para o cliente, sugestão de cClassTrib para produto novo; o resultado fiscal continua determinístico | Custo por chamada; texto pode sair estranho (resposta: texto de reserva fixo e botão de editar) | **Escolhida** |
| IA que responde perguntas livres sobre a nota ou a carteira | Parece mágico na demonstração | Em imposto a mesma pergunta precisa ter a mesma resposta; risco de inventar número | Fora por enquanto |

### Tech sugerida (24/11/2026)

- Next.js 16.4 (App Router), React 19, TypeScript, TanStack Query, Zod.
- Supabase: Postgres com RLS, Auth com `@supabase/ssr` 0.12 (cookie HTTP-only), Storage privado, Queues (pgmq).
- Worker Node 24 LTS + TypeScript.
- Motores da Receita: Java 25 + Spring Boot 4.1, SQLite somente leitura, um container cada (regime regular e Simples).
- DANFSe: Go compilado para WebAssembly, carregado no navegador.
- Railway (web, worker e os dois motores na rede privada), Asaas (assinatura), Vitest e Playwright.
- WhatsApp: Evolution API atrás de uma porta `EnviadorWhatsApp` (adaptador `adapters/evolution`), com e-mail como reserva automática quando o número cair.
- IA: API da OpenAI atrás de uma porta `RedatorIA` (modelo em `IA_MODELO`, padrão `gpt-5.4-mini`), com texto de reserva fixo se a chamada falhar. Fornecedor definido pelo Alberto em 24/11/2026 (contrato de retenção de dados e sem treinamento).
- E-mail de entrada: serviço de recebimento com webhook para o worker; o fornecedor é escolhido na spec 003.
- Consulta de CNPJ para o cadastro automático: API pública com cache e reserva.

### Riscos

| Risco | Efeito | Resposta |
|---|---|---|
| A Receita ou um player grande lança algo parecido | Perda de diferencial | A Receita não vai construir visão multi-cliente para escritório; correr para ter casos reais |
| Erro de cálculo atribuído ao Conforma | Responsabilidade | Termos de uso; cada análise mostra versão do motor e da base; a MIT entrega "como está" |
| Releases frequentes mudam resultados em centavos | Pendência aparece ou some sem o cliente entender | Regressão a cada release; changelog traduzido na tela; reanálise opcional |
| Alíquota oficial da CBS de 2027 ainda não está no motor | Projeção errada | Tabela própria com fonte e data; rótulo "simulado" em todo número de 2027 |
| Notícias não confirmadas de adiamento da CBS | Urgência menor | Acompanhar; o produto vale também em 2026 (rejeição e conformidade) |
| Custódia de certificado A1 (Fase 2) | Vazamento seria grave | Criptografia de envelope com KMS, acesso registrado, revogação pelo escritório; spec própria com revisão Sol |
| WhatsApp por QR code é API não oficial | O número de avisos pode ser bloqueado | Número dedicado obrigatório (aviso e confirmação na conexão); envio só para contatos cadastrados do cliente, com intervalo e teto diário; nada de mensagem em massa; queda detectada, escritório avisado e envio cai para e-mail; API oficial como plano B |
| Texto da IA errado ou com número inventado | Cliente recebe orientação errada | A IA nunca gera número: recebe marcadores e o Conforma preenche os valores depois; teste que recusa texto com número que não veio do motor; texto de reserva fixo; o contador vê e pode editar antes de enviar |
| XML falso chegando pelo e-mail de entrada | Pendência ou carteira poluída | Só entra XML com assinatura digital válida e CNPJ da carteira; o resto fica em quarentena, visível em Configurações |

### Segurança e LGPD

- **Papéis:** o escritório é o controlador dos dados dos clientes dele; o Conforma é operador. Contrato de operador (DPA) aceito no cadastro.
- **Base legal:** execução de contrato e cumprimento de obrigação legal do escritório (art. 7º, II e V).
- **O que o XML carrega:** CNPJ, razão social e endereço (não pessoais), e às vezes CPF, nome e endereço de pessoa física tomadora. NFS-e de serviço de saúde para pessoa física liga CPF a atendimento de saúde: tratar todo XML como potencialmente sensível (art. 11).
- **Minimização:** XML bruto apagado após 90 dias (configurável para menos); pendências e números agregados ficam, sem CPF. CPF mascarado na tela por padrão.
- **Proteção:** Storage privado com criptografia em repouso; RLS por `escritorio_id` em toda tabela; `service_role` só no worker; log nunca contém XML, chave de acesso completa ou CPF.
- **Trilha:** registro de quem viu ou baixou cada nota.
- **IA:** a IA nunca recebe XML, CPF, telefone, e-mail nem os nomes que o Conforma conhece. Recebe só dado derivado (código do erro, campo, contagem, NCM/NBS, descrição do produto) com nomes trocados por marcadores (`{cliente}`, `{responsavel}`), que o Conforma preenche depois. A descrição é texto livre e pode citar uma pessoa; o Alberto decidiu mantê-la em 24/11/2026. A OpenAI entra no DPA como suboperadora; a transferência internacional segue as cláusulas-padrão da ANPD (Res. 19/2024). O escritório pode desligar a IA e fica com o texto fixo.
- **WhatsApp:** nome e telefone dos contatos do cliente são dado pessoal do escritório (controlador). A mensagem nunca leva CPF, dado de saúde ou chave de acesso completa; leva número da nota, contagem e orientação. A sessão do WhatsApp fica cifrada; o histórico de envio guarda destinatário mascarado, hora e situação. O número só envia: quem responde recebe a mensagem automática com o canal de atendimento do escritório.
- **Cada parte com API própria (Alberto, 24/11/2026):** tela, rotas públicas, webhooks, worker, motores e fornecedores só se falam pela API de cada um, com limite de requisições e as proteções da parte. O contrato (camada `definirRota`, regras de limite, tabela por parte) está na spec 001, e toda spec de feature tem a seção "Segurança da parte".
- **E-mail de entrada e link de envio:** o mesmo tratamento do upload (Storage privado, retenção de 90 dias). O link de envio só aceita arquivo, não mostra nota nenhuma e expira.

---

## Fase 1 — Spec do produto  ✅ [PORTÃO 1: Alberto aprova visão + layout]

### Objetivo

Que o escritório contábil saiba, todo mês, quais notas da carteira saíram com IBS/CBS errado,
quanto isso pesa e o que corrigir, com o motor oficial da Receita.

### Princípios de produto (valem para toda feature)

O Conforma faz o trabalho; o contador só decide.

1. **Nada de digitar o que o sistema pode descobrir.** CNPJ, razão social, regime e cliente da nota vêm do XML ou de consulta pública.
2. **Trabalho por causa, não por nota.** Um cadastro errado no ERP do cliente que gera 40 notas erradas é uma pendência só.
3. **O sistema vai até o contador.** Resumo da manhã e avisos chegam por e-mail ou WhatsApp; não é preciso abrir o Conforma para saber o que fazer.
4. **Nunca esperar olhando para a tela.** Importação em segundo plano com aviso no fim; marcar como resolvido é instantâneo; atalhos de teclado em toda fila.
5. **A IA escreve, o motor calcula.** Todo número vem do motor oficial ou do banco; a IA só redige texto e sugere classificação para o contador confirmar.

### Público e personas

| Persona | Quem é | O que precisa | Onde usa |
|---|---|---|---|
| Dona ou sócio do escritório | Decide a compra | Reduzir risco da carteira e vender um serviço novo de conformidade ao cliente | Painel, relatório, plano |
| Analista fiscal | Usa todo dia | Importar notas, tratar a fila de pendências, explicar ao cliente | Importar, pendências, nota |
| Cliente do escritório | Não entra no sistema | Entender o que corrigir e mandar as notas sem esforço | Recebe aviso no WhatsApp ou e-mail, o relatório em PDF e o link de envio de notas |

### Escopo do MVP (dentro)

- Cadastro do escritório, equipe com papéis (dono, analista, leitura) e clientes.
- Importação por ZIP ou XML soltos, com clientes misturados; o Conforma separa pelo CNPJ do emitente e descarta duplicadas.
- Documentos: NF-e (55), NFC-e (65) e NFS-e nacional; regimes regular e Simples (alíquota efetiva informada pelo escritório).
- Análise: recálculo item a item pelo motor oficial, comparação declarado × recalculado, validação no XSD, pendências com severidade (bloqueia, corrigir, revisar), orientação de correção e memória de cálculo.
- Painel da carteira, lista e detalhe de clientes, fila de pendências, detalhe da nota.
- "Valor em jogo em 2027": diferença de IBS/CBS das pendências projetada com a tabela de alíquotas de 2027 (rótulo "simulado").
- Relatório do cliente em PDF com a marca do escritório.
- Planos, teste grátis e cobrança.
- Ferramentas grátis: visualizador de DANFSe no navegador e consulta de classificação (cClassTrib, NCM, NBS).
- Notas que chegam sozinhas: e-mail de entrada do escritório e link de envio para o cliente (sem login, só envio, com prazo).
- Pendências agrupadas pela causa ("1 ajuste resolve 6 notas"), com a visão por nota como alternativa.
- Aviso ao cliente em um clique: texto escrito pela IA a partir do resultado do motor, enviado pelo WhatsApp de avisos do escritório ou por e-mail, ou copiado.
- WhatsApp do escritório conectado por QR code, com número dedicado obrigatório e resposta automática.
- Resumo da manhã por pessoa (e-mail ou WhatsApp), só com o que é dela.
- Nota faltando: buraco na numeração e cliente sem nota no mês.
- Busca universal (Ctrl+K, aceita colar a chave de acesso) e atalhos de teclado na fila.
- Cadastro automático: cliente novo do XML já entra cadastrado; CNPJ digitado preenche o resto.
- Placar do escritório no relatório ("conferimos 412 notas, apontamos 2 com risco de recusa, corrigimos 48").

### Não-escopo / limites (fora do MVP)

- Emitir nota, transmitir à SEFAZ ou corrigir a nota pelo cliente.
- Apuração do período, cálculo do DAS ou da alíquota efetiva do Simples.
- Captura automática com certificado A1, notas recebidas (crédito), DAS × híbrido, regras do cliente e "a Receita mudou a regra": Fase 2.
- WhatsApp recebendo e tratando resposta do cliente: o número é só de envio.
- IA respondendo pergunta livre: fora por enquanto (ver Abordagens).
- CT-e, BP-e, NF3e: depois, sob demanda.
- Portal do cliente final, API pública, integrações com ERP: Fase 3 (exportação em planilha já no MVP).
- Aplicativo de celular: fora, por decisão do Alberto em 24/11/2026.

### Critérios de aceite do MVP

1. Um escritório piloto importa um mês de notas de pelo menos 10 clientes num único envio e todas as notas válidas são analisadas.
2. Cada pendência mostra a nota, o item, o código do motor, o que está errado, o impacto e a orientação; um contador do piloto concorda com pelo menos 9 de cada 10 pendências apontadas.
3. Toda análise grava versão do motor e da base de dados; trocar a versão não altera análises antigas.
4. Nenhum usuário de um escritório enxerga dado de outro (teste de isolamento por RLS).
5. O relatório do cliente sai em PDF com a marca do escritório.
6. XML bruto some do Storage no prazo de retenção configurado.
7. Um XML encaminhado para o e-mail de entrada aparece analisado na carteira sem nenhuma ação do escritório; XML sem assinatura válida ou de CNPJ fora da carteira vai para a quarentena.
8. A fila de pendências abre agrupada pela causa, e marcar uma causa como resolvida baixa todas as notas dela.
9. O aviso ao cliente sai pelo WhatsApp de avisos do escritório; com o número desconectado, sai por e-mail e o escritório é avisado.
10. Nenhum texto escrito pela IA contém número que não veio do motor ou do banco (teste automático), e nenhuma chamada à IA leva XML, CPF, CNPJ, telefone, e-mail nem os nomes que o Conforma conhece (teste automático). A descrição do produto vai limpa (sem sequência de 8 ou mais dígitos, até 300 caracteres) e, por ser texto livre, pode citar um nome: decisão do Alberto em 24/11/2026, registrada acima e na 017.
11. Cada pessoa da equipe recebe o resumo da manhã só com as pendências e os clientes dela.

### Mapa de features

Estimativa no padrão da casa: tamanho XS a XL, complexidade, se paraleliza e de quem depende.

| # | Feature | Fase | Tamanho | Complexidade | Paraleliza | Depende de |
|---|---|---|---|---|---|---|
| 001 | Fundação: monorepo, auth, escritório (tenant), papéis, RLS, cadastro automático por CNPJ | MVP | M | média | não (base) | — |
| 002 | Motores oficiais: containers fixados, adaptador, esteira de versão e regressão | MVP | L | alta | sim, com 001 | — |
| 003 | Entrada de notas: upload, e-mail de entrada, link de envio, quarentena, leitura de NF-e/NFC-e/NFS-e, roteamento por CNPJ, deduplicação | MVP | XL | alta | não | 001 |
| 004 | Análise: entrada do motor, comparação, catálogo de pendências, agrupamento por causa, nota faltando | MVP | XL | alta | não | 002, 003 |
| 005 | Telas: painel, clientes, pendências por causa, busca Ctrl+K e atalhos | MVP | L | média | sim, após contrato da 004 | 004 (contrato) |
| 006 | Detalhe da nota e aviso ao cliente: lado a lado, memória de cálculo, DANFSe, tela de aviso | MVP | M | média | sim, com 005 | 004 (contrato), 016, 017 |
| 007 | Relatório do cliente em PDF com o placar do escritório | MVP | M | média | sim | 004 |
| 008 | Planos, teste grátis e cobrança (Asaas) | MVP | M | média | sim | 001 |
| 009 | Ferramentas grátis: DANFSe no navegador e consulta de classificação | MVP | S | baixa | sim | 002 (consulta) |
| 013 | Resumo da manhã por pessoa e alertas (e-mail e WhatsApp) — antecipada da Fase 2 | MVP | S | baixa | sim | 004, 016 |
| 016 | WhatsApp de avisos do escritório: conexão por QR, número dedicado, teto e intervalo, resposta automática, reserva por e-mail | MVP | M | média | sim, com 004 | 001 |
| 017 | IA redatora: porta `RedatorIA`, marcadores no lugar de nomes, texto de reserva, guarda contra número inventado | MVP | M | média | sim, com 004 | 001 |
| 015 | Regras do cliente: classificação confirmada por produto, sugestão de cClassTrib pela IA, planilha de/para para o ERP | 2 (primeira da fila) | M | média | — | 004, 017 |
| 010 | Captura automática com certificado A1 (ADN da NFS-e e distribuição de NF-e, KMS) | 2 | XL | alta | — | 003 |
| 011 | Notas recebidas e crédito do cliente | 2 | L | alta | — | 004 |
| 012 | Simples: DAS × híbrido, como relatório de consultoria que o escritório vende | 2 | L | alta | — | 004, 007 |
| 014 | Prévia 2027 por cliente, como relatório de impacto que o escritório vende | 2 | M | média | — | 004, 007 |
| 018 | "A Receita mudou a regra": a cada versão do motor ou da tabela, quais clientes e notas mudam | 2 | M | média | — | 002, 013 |

O MVP passa de 9 para 12 features. A 003 sobe de L para XL por causa do e-mail de entrada, que é o item
mais pesado das inclusões; as outras cabem nas specs existentes ou são pequenas (013, 016, 017).

### Arquitetura

Monorepo (convenção B do `CONVENCAO-ESTRUTURA-E-NOMES.md`), porque web e worker dividem a regra de
leitura do XML e de comparação.

```
apps/web            Next.js 16: rotas finas, features/<x>/{ui,hooks,api,model}, shared/ui, app/api/v1
apps/worker         Node 24: consome a fila, lê o XML, chama o motor, grava pendências (hexagonal leve)
packages/dominio    regra pura: XML → entrada da calculadora, comparação, catálogo de pendências
deploy/motores      Dockerfiles que constroem os motores da Receita a partir da tag oficial
supabase/           migrations, RLS, testes SQL sobre a recusa
e2e/  docs/  specs/
```

Fluxo de uma importação:

1. A tela envia o ZIP para o Storage privado e cria o lote (`api/v1/lotes`).
2. O worker abre o ZIP, lê cada XML, identifica cliente pelo CNPJ do emitente, descarta duplicada pela chave de acesso e enfileira uma análise por nota.
3. Para cada nota, o worker monta a entrada a partir do que foi declarado, chama o motor certo (regime regular ou Simples não assistido) no modo observabilidade, valida o XML no XSD e compara item a item.
4. O resultado vira pendências com severidade, impacto e orientação, gravadas com a versão do motor e da base.
5. O painel lê só agregados e pendências; o XML bruto é apagado no fim da retenção.

Esteira dos motores: uma Action diária olha as releases do GitHub da Receita, gera a imagem nova,
roda os 110 casos de teste da própria Receita mais o conjunto de notas reais anonimizadas do
Conforma e publica o diff. A promoção para produção é manual.

### Telas (protótipo)

| Tela | Para quem | Objetivo |
|---|---|---|
| Entrar | todos | Entrar ou começar o teste grátis |
| Boas-vindas | dona | Configurar o escritório e chegar ao Raio-X grátis em três passos |
| Painel da carteira | dona e analista | Ver em 10 segundos a saúde da carteira e o que pede atenção hoje |
| Clientes | analista | Achar o cliente e ver conformidade, pendências e última análise |
| Cliente | analista | Visão do cliente, notas e cadastro (prévia 2027 marcada como Fase 2) |
| Importar notas | analista | Enviar o lote e ver o resultado da leitura |
| Pendências | analista | Fila de trabalho com filtro por severidade, atribuição e baixa |
| Nota | analista | Declarado × recalculado, por que está errado, memória de cálculo e como corrigir |
| Relatório do cliente | dona e analista | Montar e enviar o relatório com a marca do escritório |
| Ferramentas | público e analista | Consulta de classificação e visualizador de DANFSe |
| Configurações | dona | Escritório, equipe, plano, conexões (e-mail de entrada, WhatsApp, resumo, IA), motor e alíquotas, privacidade |
| Avisar o cliente | analista | Juntar as pendências do cliente numa mensagem escrita pela IA e enviar pelo WhatsApp ou e-mail |
| Resumo da manhã | todos | O que cada pessoa recebe às 7h30, por e-mail e WhatsApp |
| Busca (Ctrl+K) | analista | Achar nota, cliente ou chave de acesso e agir sem navegar |
| Regras do cliente | analista | Classificação confirmada por produto, sugestões da IA e planilha de/para (Fase 2) |
| Envio de notas (visão do cliente) | cliente do escritório | Mandar as notas do mês por um link, sem login |

Todos os números do protótipo são fictícios.

### Validação antes de codar (paralela à revisão do layout)

1. **Prova do motor:** subir os dois motores em Docker e rodar um lote de XML real (com autorização do dono dos dados). Sai daqui a lista real de pendências que o motor consegue apontar. Se o lote não mostrar nada útil, a tese é revista antes da 001.

## Fase 2 — Explorar: achados da prova do motor (24/11/2026)

Detalhe, números e como repetir: `prova-motor/README.md`. O lote real ainda não rodou: depende da autorização do dono dos dados, e o harness já está pronto para ele.

- **O motor sustenta a tese.** Os dois motores sobem sem Docker (JDK 25 portátil) e passam em todos os testes oficiais: 1.314 no regime geral e 376 no Simples, sem falha. Os exemplos da Receita saem ao centavo.
- **As causas do protótipo são reais.** Com um leitor de XML de prova, o motor apontou a causa certa em 21 de 21 notas sintéticas (10 NF-e e 11 NFS-e). Foram as 8 causas do catálogo: CBS diferente, IBS na esfera errada, classificação incompatível (REG-011), desconto fora da base, total não fecha, grupo ausente, 1 centavo e XML fora do leiaute. A NFS-e acrescentou mais duas: "Indicador de operação incompatível com o serviço" e "Local de incidência do IBS diferente".
- **Desempenho.** Uma instância confere de 125 a 140 NF-e de 5 itens por segundo e cerca de 200 NFS-e por segundo, com mediana de cerca de 5 ms por chamada. O mês inteiro de um escritório cabe em segundos, então o gargalo do produto não é o motor.
- **O Conforma compara, o motor não.** Nenhum endpoint lê uma NF-e pronta. Ler o XML, montar a entrada e comparar declarado com recalculado é da feature 004, e o harness serve de ponto de partida para os testes dela.
- **2027 em diante:** sem as alíquotas oficiais, uma alíquota errada não é detectável só com o motor. Entra uma tabela de alíquotas de referência mantida pelo Conforma, com vigência, e a etiqueta "simulado" continua.
- **Simples:** a alíquota efetiva vem do PGDAS-D, então o MVP confere atividade, classificação e conta. A alíquota fica com a 012. O adaptador precisa ler `erros` e também `motivoEstado` (item `NAO_CALCULADO`).
- **Assinatura:** o motor não confere assinatura digital. A quarentena da 003 verifica a assinatura do XML; o teste "assinatura adulterada vai para a quarentena" continua valendo e passa a ser só nosso.
- **NFS-e:** a observabilidade não confere o indicador de operação nem o local de incidência. Calculou sem erro uma obra com a classificação errada. O adaptador de NFS-e chama também `/nfse/indicador-operacao/validate` e `/nfse/local-operacao`. A própria NFS-e de modelo da Receita tem indicador e classificação incompatíveis com o NBS. NFS-e de prestador do Simples não é coberta pelo motor do Simples 1.0.2 e vai para "conferir à mão".
- **Nota anterior a 2026:** o motor responde REG-028 (tipo de documento fora de vigência). O produto trata como "fora da reforma", não como pendência.
- **Para a spec 002:** imagem em dois estágios com o banco gerado no build, cerca de 1 GB por motor, 15 s de carência no healthcheck, porta de gestão configurável e uma nota de aquecimento ao subir.

### Contratos congelados

Ficam nas specs 002 (porta do motor), 003 (formato do lote e da nota lida) e 004 (formato da
pendência), antes de qualquer trabalho em paralelo.

### Testes esperados (no nível do produto)

- Isolamento entre escritórios (RLS) em toda tabela.
- Os 110 casos de teste da Receita passam pelo adaptador do motor sem diferença.
- Nota com o caso da rejeição 1091 (itens de R$ 2.315,79 e R$ 690,52) gera a pendência "Total de CBS difere da soma dos itens".
- ZIP com duplicadas, arquivo que não é nota e CNPJ não cadastrado gera o resumo certo do lote.
- Retenção apaga o XML e mantém a pendência.
- XML com assinatura adulterada que chega pelo e-mail de entrada vai para a quarentena e não gera pendência.
- A mesma causa em 6 notas vira 1 pendência agrupada com 6 notas; resolver a causa baixa as 6.
- Sequência 18.200, 18.202 gera o aviso de nota faltando 18.201.
- O texto da IA com um número que não veio do motor é recusado e cai no texto de reserva.
- A chamada à IA não contém CPF, telefone, e-mail ou nome de pessoa (teste sobre o corpo enviado).
- WhatsApp desconectado: o aviso sai por e-mail e o escritório recebe o alerta de queda.

### Fronteira de arquivos

Definida por feature nas specs 001 em diante.
