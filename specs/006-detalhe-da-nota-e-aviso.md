# Spec — Conforma · Detalhe da nota e aviso ao cliente

- ID: 006
- Autor (agente): Criador
- Data: 24/11/2026
- Tier: T2 (LGPD e IA)
- Status: aprovada nos Portões 1 e 2 em 25/11/2026; as decisões sem resposta na tabela ficam como a recomendação
- Branch: feat-detalhe-e-aviso   ·   Worktree: worktrees/conforma/feat-detalhe-e-aviso
- Tamanho: L · complexidade média-alta (o mapa da 000 dizia M; a fila de aviso, o módulo no worker e o gerador de DANFSe não estavam na conta) · paraleliza com 005 e 007 depois do contrato da 004 na `main`; por dentro, domínio ∥ banco ∥ teste do WASM, depois worker e rotas, e as telas por último · depende de: 004 (contrato), 016, 017 (e 001, 003 e 008, pela conta, pelo XML e pelos contatos) · libera: nada além do piloto (a 005 e a 007 só linkam para as páginas daqui)

## Fase 0 — Kickoff

### Contexto

Depois da 004, o escritório sabe que uma nota tem pendência. Falta o que o contador faz com ela:

- abrir a nota e ver, item a item, o que o emitente declarou ao lado do que o motor oficial calculou;
- entender o porquê (memória de cálculo, orientação, o "não apurado" com motivo);
- baixar o XML, ver o DANFSe e reabrir uma baixa dali;
- avisar o cliente, que é quem emite a nota e quem corrige o ERP, sem escrever a mensagem do zero.

A 006 entrega as duas telas aprovadas no protótipo (Nota e Avisar o cliente) e a API que elas precisam. Ela não calcula nada: tudo o que mostra vem da `AnaliseDaNota` da 004. Ela não envia nada: o envio é do Mensageiro da 016, e o texto é da IA redatora da 017, que escreve com marcadores e deixa o Conforma preencher os valores.

A regra de sempre vale aqui: nota que não foi conferida nunca aparece como certa, e nenhum número do texto ao cliente vem de outro lugar que não o motor ou o banco.

### O que foi medido, e o que ainda falta medir

Esta feature não afirma nenhum número sobre a carteira de um escritório real: ainda não há lote real (decisão 10 da 004). O que vale como fato vem do código e das specs aprovadas:

| Número | De onde vem | Reproduzir |
|---|---|---|
| A guarda de saída da 017 recusa texto com mais de 1.200 caracteres | código da 017 | `grep -n TAMANHO_MAXIMO_DO_TEXTO packages/dominio/src/redacao/index.ts` |
| A guarda de entrada da 017 recusa descrição de produto com mais de 300 caracteres (e o pedido inteiro cai na reserva) | código da 017 | `grep -n TAMANHO_MAXIMO_DA_DESCRICAO packages/dominio/src/redacao/index.ts` |
| O Mensageiro espera de 20 a 45 s entre mensagens do mesmo número, no máximo 150 por dia, das 8h às 20h | spec 016 | seção "Perguntas e respostas", item 3 |
| O gerador de DANFSe aceita XML de até 5 MiB, o mesmo teto do leitor da 003 | README do gerador da Receita e spec 003 | página do repositório `calculadora-rtc-gerador-danfse` |
| Gerador `calculadora-rtc-gerador-danfse` tag `1.0.0`, commit `8d79e6b2f7fad6375340afcb51c85ed370c64a14`, Go 1.27.0 | `deploy/danfse/VERSAO.json` | `deploy/danfse/build.sh --conferir` |
| O `cmd/danfse-wasm` do gerador expõe `danfseWasm.gerarPdf(json)`: entrada é um texto JSON `{xml, stc, canhoto}`, saída é `{pdf, size}` (PDF em base64) ou `{error}`; `danfseWasm.ready` diz se subiu | código do gerador, `cmd/danfse-wasm/main.go` | `grep -n gerarPdf cmd/danfse-wasm/main.go` no clone da tag |
| `danfse.wasm` com 29.113.649 bytes (27,8 MiB) crus, 7.615.631 bytes (7,3 MiB) em gzip -9 e 4.897.666 bytes (4,7 MiB) em brotli | build de 25/11/2026 | `deploy/danfse/build.sh` e `gzip -9 -c danfse.wasm \| wc -c` |
| No Node 24: ler o arquivo 10 ms, instanciar 25 ms, iniciar o Go 110 a 135 ms, gerar o PDF de uma NFS-e sintética 530 a 680 ms (3 rodadas, a primeira é a mais lenta), PDF de 79 KB, 164 MB de memória do processo | Node 24, uma máquina de desenvolvimento | harness do passo 1; é só uma aproximação do navegador |
| O gerador aceita o CPF do tomador mascarado com 11 posições (`***456789**`) e imprime `***.456.789-**`. Com a máscara já formatada (`***.456.789-**`, 14 posições) ele aceita mas embaralha a impressão (`**.*.4.56./789--**`). O texto do PDF com a máscara não tem o CPF fictício, nem formatado nem sem formatar | PDF gerado e lido com `pdftotext` e com o teste | `apps/web/shared/danfse/integracao/gerar-danfse.test.ts` |
| O build é reproduzível: o mesmo SHA-256 (`35426a6d...f7328d`) em três builds, um deles com cache do Go limpo e outro a partir de um clone novo noutra pasta (flags `-trimpath -buildvcs=false -ldflags="-s -w -buildid="`, mesma versão do Go) | `deploy/danfse/build.sh --conferir` | o mesmo comando, duas vezes |

**Veredito do passo 1: vai.** O WASM compila, expõe a função, gera o PDF em cerca de 0,6 s no Node e aceita o CPF mascarado; a decisão 2 fica com a máscara no navegador, sem o clique de confirmação. O ponto de atenção é o peso: 7,3 MiB em gzip (4,7 MiB em brotli) passam do que é leve para a primeira abertura. O `.wasm` só pode ser baixado quando a pessoa abre o DANFSe (nunca no carregamento da página), com cache longo do navegador (o nome do arquivo leva o SHA-256), e a Vercel serve em brotli. A máscara deve ter 11 posições sem pontuação.
| **Ainda não medido:** o peso da resposta `AnaliseDaNota` da nota de 990 itens (o maior caso da NF-e) | depende da 004 | teste do critério 4 |
| **Ainda não medido:** taxa de aviso editado antes de enviar, taxa de texto de reserva, avisos por cliente | só existem no piloto | consultas do piloto, guardadas fora do repositório público, escritas no passo 10 e rodadas no piloto |

A média esconde o defeito, então as consultas do piloto medem o **maior aviso** (itens e notas citadas) e o **maior cliente**, e não o aviso médio.

### Perguntas e respostas

1. **O que entra num aviso e para quem vai?**
   - O contato do cliente que tem `recebeAvisos`. Um aviso junta até 5 causas abertas do mesmo cliente ("1 ajuste resolve 6 notas") e a pessoa escolhe quais entram.
   - Vindo da nota, o aviso nasce só com as pendências abertas daquela nota.
   - O limite de 5 sai da guarda de saída da 017 (1.200 caracteres). É proposta, a confirmar com o texto real do piloto (decisão 7).
2. **Quem escreve o texto?**
   - A 017, com marcadores. A 006 monta o pedido e preenche os valores; a pessoa lê, edita e só então envia. Nenhum aviso sai sem o clique dela.
   - O que o catálogo da 004 chama de "orientação" fala com o contador ("Peça ao cliente..."). Para o cliente, a 006 tem textos próprios (decisão 4).
3. **Onde o DANFSe é gerado?**
   - No navegador, como diz a 000. O XML sai do Storage privado por URL assinada de 60 s (rota da 003, com trilha) e vai só para o navegador da pessoa. Não entra serviço novo, e o XML não passa por mais nenhum servidor.
   - Só existe DANFSe para NFS-e. NF-e e NFC-e mostram os dados e o XML, sem página impressa.
4. **O que o aviso nunca leva?**
   - CPF, CNPJ, chave de acesso inteira, dado de saúde e XML. O texto final é conferido no servidor antes de sair.
   - A IA só vê o que a 017 deixa: código e título da pendência, orientação, NCM e NBS como marcador e a descrição do produto (decisão do Alberto, 24/11/2026).
5. **E se a IA, o WhatsApp ou a conta falharem?**
   - IA desligada, fora do ar, sem chave, acima do teto ou texto recusado: texto de reserva, e a tela diz "texto padrão".
   - WhatsApp desconectado: o Mensageiro cai para o e-mail do contato.
   - Conta suspensa: o aviso nem é criado (422 `CONTA_SUSPENSA`).

### Opções consideradas

| Decisão | Opção | Ganha | Perde | Escolha |
|---|---|---|---|---|
| Onde roda o DANFSe | A. Navegador (Go em WebAssembly) | Sem serviço novo; o XML só vai ao navegador da pessoa; reaproveita na 009 | CSP precisa de `wasm-unsafe-eval`; o build WASM do gerador não está documentado; peso do `.wasm` | **A**, condicionada ao teste do passo 1 |
| | B. Container do gerador na rede privada, como os motores | Interface HTTP documentada (`POST /api/danfse`) | Terceiro serviço para fixar, vigiar e pagar; o XML passa por mais um processo | plano B (decisão 1) |
| Como o aviso chega ao Mensageiro | A. Fila nova `avisos` e um módulo no worker que chama o Mensageiro | Usa o Mensageiro de verdade (canal, teto, janela, deduplicação); o web nunca envia | Fila nova na lista fechada `privado.fila_conhecida` | **A** |
| | B. O web grava `mensagem` e enfileira em `mensagens`, como o teste da 016 | Sem fila nova | Copia a regra de canal, teto e janela no web; o teste da 016 só serve para telefone avulso | |
| | C. Rotina de 1 minuto que varre avisos `pedido` | Nenhuma fila nova | Até um minuto de atraso, a mais, antes do intervalo do Mensageiro | rede de segurança, não o caminho principal |
| Unidade do aviso | A. A causa (com a lista opcional de notas) | Aviso de 400 notas é uma linha; combina com "1 ajuste resolve N notas" | O "avisado" não é por pendência | **A** |
| | B. A pendência | Marca exata | Milhares de linhas por aviso | |
| Rascunho | A. Sem estado: o servidor redige e devolve; só o envio grava | Nenhum texto de IA guardado sem necessidade | Fechar a tela perde o rascunho | **A** |
| | B. Rascunho salvo | Retoma depois | Texto com nome de cliente guardado sem envio | |
| Texto ao cliente | A. Reusar título e orientação do catálogo da 004 | Nada a manter | A orientação fala com o contador e iria crua para o cliente na reserva | |
| | B. Catálogo próprio da 006, um texto por código, sem algarismo | O cliente lê o que o cliente faz | 12 textos para manter | **B** |

### Tech sugerida

Nenhuma dependência nova no servidor. Zod 4 (`z.strictObject`), TanStack Query e o `definirRota` já estão fixados nas specs 001 a 004.

No navegador entra o gerador de DANFSe da Receita (Go, licença MIT) compilado para WebAssembly, com o `wasm_exec.js` da mesma versão do Go. A versão do gerador fica fixada por tag e commit, e o `.wasm` tem o SHA-256 conferido no CI, como os motores (002). O arquivo não vai para o git.

Consulta ao Context7 (MDN) em 24/11/2026: com `script-src` na política, o navegador bloqueia a compilação de WebAssembly, e a palavra `'wasm-unsafe-eval'` é a forma estreita de liberar, sem abrir `eval` de JavaScript. A CSP de hoje (`apps/web/server/csp.ts`) usa `strict-dynamic` e não tem essa palavra; também não tem `worker-src` nem `blob:` em `frame-src`. Isso é ponto de contato com a 001 (decisão 11).

### Riscos

| Risco | Efeito | Resposta |
|---|---|---|
| O build WASM do gerador não expõe o que precisamos | Sem DANFSe no navegador | Passo 1 é um teste antes de tudo; se falhar, plano B (container) por decisão do Alberto |
| O gerador não aceita CPF mascarado no XML | Ou o PDF mostra o CPF, ou não abre | Máscara que mantém as 11 posições; se não servir, o DANFSe só abre depois de um clique confirmado e registrado na trilha (decisão 2) |
| Descrição de produto com nome de pessoa chega à IA | Dado pessoal em suboperador | Decisão do Alberto, já no DPA; só NF-e e NFC-e levam descrição (a 003 não guarda a da NFS-e, decisão 3); limpeza de sequências de 8 ou mais dígitos antes do envio |
| A IA repete na mensagem um trecho da descrição | Dado pessoal ou de saúde no texto ao cliente | A pessoa revisa tudo; NFS-e vai sem descrição; o piloto mede quantos avisos são editados |
| A IA tira os números das notas do texto | O cliente não sabe quais notas | Os marcadores `{notas_N}` são obrigatórios na saída e também ficam dentro do título que a reserva imprime |
| Aviso grande demais para o texto de 1.200 caracteres | Cai sempre na reserva | Teto de 5 itens por aviso, medido no piloto |
| Mensagem de aviso entregue duas vezes (a fila entrega pelo menos uma vez) | Cliente recebe duplicado | `Idempotency-Key` no pedido; chave `aviso:{id}` no Mensageiro; o consumidor procura a mensagem antes de criar |
| Texto de aviso fica guardado além do necessário | LGPD | O texto mora em `aviso.texto` só até virar `mensagem` (90 dias, da 016); varredura apaga o que sobrar |
| Nota de 990 itens trava a tela | Detalhe inutilizável | Linhas virtualizadas (até 50 montadas), filtro "só com diferença"; teste do maior caso |
| Memória de cálculo vem como JSON livre (`unknown`) | Tela quebra ou mostra o que não deve | Leitura como árvore de texto, com profundidade e tamanho limitados; nunca HTML |
| Fila nova `avisos` mexe na lista fechada de filas | Conflito com migração de outra frente | A migração repete a lista inteira vigente mais `avisos`; o merge confere a ordem (decisão 10) |

### Segurança e LGPD

- **Que dado a 006 toca:**
  - a nota lida (`nota.lida`), que não tem CPF nem texto livre de NFS-e (003);
  - o XML, só no navegador, por URL assinada de 60 s e com trilha;
  - contatos do cliente (nome, telefone, e-mail): dado pessoal do escritório, que é o controlador;
  - pendências e causas (004), que não têm dado pessoal;
  - o texto do aviso e o destino, que moram na `mensagem` da 016 (destino só mascarado e em hash; texto por 90 dias).
- **CPF mascarado por padrão.** A nota lida nunca tem CPF; ele só existe no XML. Por isso a máscara vale no DANFSe: antes de o gerador receber o XML, os elementos `CPF` são trocados por uma versão mascarada (`***.456.789-**`). "Mostrar CPF" é ação de dono ou analista, gera de novo o PDF e deixa `nota.cpf_exibido` na trilha. A máscara é proteção de tela: o XML baixado continua inteiro, e o que protege o acesso a ele é o papel e a trilha de `nota.xml_baixado`.
- **O texto do aviso nunca leva CPF nem dado de saúde:**
  - por construção, o texto sai do catálogo da 006, de marcadores e de números do banco; a única fala livre é a da IA, que não escreve dígito;
  - o servidor recusa, no envio, texto com CPF, CNPJ ou chave de acesso (422 `TEXTO_COM_DADO_PESSOAL`);
  - não existe detector de dado de saúde. A proteção é a descrição da NFS-e não ir para a IA, a revisão obrigatória da pessoa e o aviso fixo no campo de edição.
- **O que vai para a IA:** só o que a 017 permite (`PedidoDeTexto`). A 006 acrescenta duas regras: a descrição vai só de NF-e e NFC-e, com até 300 caracteres e sem sequência de 8 ou mais dígitos, e o corpo que chegaria à OpenAI é capturado em teste. A tela mostra "o que a IA recebeu" (pedido sem valores), como no protótipo.
- **Trilha (`evento_auditoria`):**

| Ação | Quando | Detalhes |
|---|---|---|
| `nota.vista` | a pessoa abre o detalhe (uma por pessoa e nota a cada 15 minutos) | nenhum |
| `nota.cpf_exibido` | a pessoa pede "Mostrar CPF" | nenhum |
| `nota.xml_baixado` | baixar o XML ou abrir o DANFSe (já é da 003) | nenhum |
| `aviso.pedido` | a pessoa envia um aviso | canal pedido, número de itens, origem do texto, se foi editado. Nunca nome, texto nem valor |

  O dono lê a trilha pela política que a 001 já tem. Tela de trilha fica fora (decisão 9).
- **Base legal e retenção:** as da 000 (execução de contrato e obrigação legal do escritório, art. 7º, II e V). A 006 não cria cópia do texto: ele fica na `mensagem` por 90 dias e depois é apagado pela rotina da 016.
- **Quem lê e escreve:**

| Dado | Lê | Escreve |
|---|---|---|
| Dados e análise da nota | dono, analista e leitura | ninguém (a 004 e a 003 escrevem) |
| `aviso` e `aviso_item` | dono e analista | só funções (a pessoa pelo `criar_aviso`, o worker pelas funções dele) |
| Texto enviado | dono e analista, pelo detalhe do aviso, por 90 dias | rotina da 016 apaga |
| XML | dono e analista, por URL de 60 s | ninguém |

- **Log:** web e worker registram só id, contagem, canal, código de regra e duração. Nunca texto, nome de contato, telefone, e-mail, descrição, XML nem CPF. O redator do log da 001 continua valendo, e há sonda.

## Fase 1 — Spec  ⏳ [PORTÃO 1: Alberto aprova]

### Objetivo

Que o contador abra uma nota e entenda, lado a lado, o que foi declarado e o que o motor calculou, e que avise o cliente com um texto claro, revisado por ele e enviado pelo canal do escritório, sem CPF, sem dado de saúde e sem nenhum número que não venha do motor ou do banco.

### Escopo (dentro)

1. **Detalhe da nota** (`/notas/{id}`):
   - cabeçalho com resultado, versão do motor e ações;
   - tabela item a item, declarado × motor, com os totais;
   - memória de cálculo do item (texto em linguagem simples e o bruto do motor);
   - pendências da nota com orientação e as ações da 004 (corrigir, ignorar, reabrir);
   - "não apurado" com motivo e o que fazer;
   - histórico (análises e avisos);
   - baixar XML e DANFSe.
2. **DANFSe da NFS-e no navegador**, com CPF mascarado por padrão.
3. **Dados da nota** que a 004 não traz: classificação, descrição, NCM, NBS, quantidade, regime e destinatário sem CPF.
4. **Aviso ao cliente** (`/clientes/{id}/avisar`):
   - escolher até 5 causas (ou as pendências da nota) e o contato;
   - escolher o canal (WhatsApp, e-mail ou só copiar);
   - texto redigido pela 017, com marcadores, guardas e reserva;
   - revisão e edição pela pessoa;
   - envio pelo Mensageiro;
   - ver o que a IA recebeu.
5. **Histórico do aviso** por cliente, por causa e por nota, com a situação que o Mensageiro dá à mensagem.
6. **Trilha** de quem viu a nota, de quem pediu o CPF e de quem mandou o aviso.
7. **Textos ao cliente**: um título e uma orientação por código do catálogo da 004.
8. **Fila `avisos` e módulo do worker** que liga o aviso ao Mensageiro, com varredura.

### Não-escopo (fora)

- Calcular, comparar ou mudar pendência: é da 004. A 006 só chama as rotas dela.
- Texto de IA novo, tom por público ("quem emite" ou "dono da empresa") e "reescrever mais curto": exigem campo novo na 017 (decisão 5).
- DANFE de NF-e e NFC-e. O Conforma só tem o gerador de DANFSe.
- DANFSe de NFS-e que não esteja no leiaute nacional.
- Ler a descrição da NFS-e (decisão 3).
- Receber a resposta do cliente (016 e 000).
- "Incluir no relatório do cliente" (botão do protótipo): é da 007.
- "Só copiar o texto" não grava aviso nem marca "avisado" (decisão 8).
- Tela da trilha de auditoria (decisão 9).
- Marcar a pendência como "avisada" dentro da 004: o estado da pendência não muda (decisão 6).
- Aviso agendado para um dia e hora. O Mensageiro já escolhe o horário.
- Aviso para a equipe (resumo da manhã é da 013).

### Segurança da parte

| Parte | Por onde | Proteções |
|---|---|---|
| Telas | `api/v1/notas/{id}/dados`, `notas/{id}/cpf-exibido`, `avisos/**` | Toda rota por `definirRota`, com papel, limite, Zod `strictObject` e `exigeContaAtiva` (padrão em método que altera). Tabela abaixo |
| Reuso | rotas da 001, 003, 004, 016 e 017 | Mesmas proteções delas; a 006 não abre caminho novo para dado |
| Servidor | `apps/web/server/aviso/` | Pedido da IA montado no servidor, nunca no navegador; `redigirComGuardas` da 017 é a única porta para a IA; texto final conferido antes de gravar |
| Worker | fila `avisos`, mensagem validada por Zod estrito | `service_role` só no worker; o envio só sai pelo Mensageiro; log só com id e contagem |
| Banco | RLS fechada por padrão; escrita só por função | `GRANT select` por coluna (sem `texto`); funções em `privado` com wrapper `public` `security definer`, `set search_path = ''` e comentário `rpc:` |
| Navegador | WASM em Web Worker | CSP com `wasm-unsafe-eval`, `worker-src 'self'` e `blob:` só em `frame-src`; nunca `unsafe-eval` em produção |

| Rota | Papéis | Limite | Conta |
|---|---|---|---|
| `GET /notas/{id}/dados` | dono, analista, leitura | `leitura` | não exige |
| `POST /notas/{id}/cpf-exibido` | dono, analista | `escrita` | não exige (é leitura com trilha) |
| `POST /avisos/rascunho` | dono, analista | `escrita` e `rascunho_de_aviso` | ativa |
| `POST /avisos` (exige `Idempotency-Key`) | dono, analista | `escrita` e `aviso` | ativa |
| `GET /avisos` e `GET /avisos/{id}` | dono, analista | `leitura` | não exige |

Regras novas em `apps/web/server/limites.ts` (valores propostos; trocar é mexer só nesta linha):

```ts
// 006 · Detalhe da nota e aviso ao cliente
rascunho_de_aviso: { chave: "pessoa", maximo: 20, janelaSegundos: MINUTO },
aviso: { chave: "escritorio", maximo: 100, janelaSegundos: HORA },
```

O rascunho gasta uma chamada da 017 (que tem a própria regra `ia` e o teto de 2.000 textos por mês), por isso tem limite por pessoa.

### Dados da nota e DANFSe

**Dados da nota.** A 004 devolve valores e pendências, mas não a classificação, a descrição nem o emitente. A função `dados_da_nota` lê `nota.lida` e devolve só uma projeção segura:

- emitente: CNPJ, razão social, UF, município e o regime (do `crt` do leitor 2.0.0; enquanto ele não entrar, de `simples`);
- destinatário: tipo, CNPJ, UF e município. Pessoa física aparece como "Pessoa física", sem CPF (a nota lida nunca o teve);
- por item: número, descrição (só NF-e e NFC-e, até 300 caracteres), NCM, NBS, CFOP, quantidade, unidade, CST, cClassTrib e os componentes;
- NFS-e: os campos de `DadosNfse` da 003 (nenhum é texto livre);
- DANFSe: se está disponível e por quê não, e a situação que o gerador recebe.

Abrir a nota por essa rota grava `nota.vista`.

**DANFSe.** Fluxo, sempre no navegador:

1. a tela pede `GET /notas/{id}/xml` (003). A trilha de `nota.xml_baixado` sai daí, e o papel `leitura` não tem a rota;
2. busca o XML na URL assinada (60 s) com `fetch`, direto do Storage (a CSP já libera a origem do armazenamento em `connect-src`);
3. troca o conteúdo dos elementos `CPF` por 11 posições mascaradas, com `DOMParser`, antes de qualquer outra coisa;
4. entrega o XML a um Web Worker que carrega o `.wasm` e devolve o PDF;
5. mostra o PDF num quadro (`blob:`) e oferece "Baixar PDF".

Regras:

- só NFS-e tem DANFSe. NF-e e NFC-e mostram "O Conforma gera o DANFSe da NFS-e; para esta nota, baixe o XML";
- XML apagado pela retenção (`xmlDisponivel = false`): a aba diz que o arquivo foi apagado e a data (`xml_apagado_em`); nada é gerado;
- situação para o gerador: nota `lida` vai como válida (0) e `cancelada` como cancelada (2). O resto do que o gerador aceita (`canhoto` e o valor 1, substituída) fica no padrão dele;
- XML acima de 5 MiB já não existe (a 003 recusa);
- a geração acontece no aparelho da pessoa, então a 006 não mede nem registra o conteúdo do PDF.

O módulo do gerador (`apps/web/shared/danfse/`) nasce na 006 porque ela é a primeira a precisar, e a 009 passa a reusar (decisão 1).

### Aviso ao cliente

**Fluxo:**

1. a pessoa chega por `/clientes/{id}/avisar` (com `causaId` e `notaId` opcionais, da 005 e da nota). A tela carrega:
   - o cliente (`GET /clientes/{id}`);
   - as causas abertas dele (`GET /causas?clienteId=...&situacao=aberta`, da 004);
   - os contatos (`GET /clientes/{id}/contatos`);
   - a conexão do WhatsApp (`GET /whatsapp`, da 016);
   - a configuração da IA (`GET /ia`, da 017);
2. escolhe os itens (até 5 causas) e o contato (só aparece como escolhível quem tem `recebeAvisos`) e o canal;
3. `POST /avisos/rascunho` devolve o texto, o assunto, a origem (IA ou reserva), o canal que valeria agora e quantas pendências já foram avisadas a este contato nas últimas 24 horas;
4. a pessoa lê, edita à vontade e escolhe "Enviar";
5. `POST /avisos` confere de novo tudo no servidor e cria o aviso. O worker liga o aviso ao Mensageiro, que escolhe o canal, o horário, o teto e a janela. A tela mostra a situação e, quando o Mensageiro marca um horário depois, "sai às ..." (`agendadaPara`);
6. "Só copiar o texto" não chama o servidor.

**O que o servidor faz no rascunho** (`apps/web/server/aviso/`):

1. confere papel, conta ativa, cliente `ativo`, contato do cliente com `recebeAvisos` e ao menos um canal possível (`escolherCanal` da 016 devolve não nulo);
2. resolve cada item: causa do cliente em estado aberto, e as pendências abertas dela (todas, ou só as das notas indicadas). Item sem pendência aberta é 422 `NADA_PARA_AVISAR`;
3. monta o `PedidoDeTexto` (domínio `aviso`) e o `valores`:
   - `tipo: "aviso_cliente"`; o tom é o da configuração do escritório (a 017 aplica);
   - **obrigatórios:** `{cliente}`, `{escritorio}` e `{notas_1}` a `{notas_N}`;
   - **um fato por causa:** `codigo`; `titulo` = o título ao cliente da 006 seguido de `(notas {notas_i})`, para a reserva também listar as notas; `orientacao` = a orientação ao cliente da 006; `campos` do catálogo; `marcadores` = `{notas_i}`, `{qtd_i}`, `{valor_i}` (só quando a causa tem valor em jogo), `{ncm_i}` ou `{nbs_i}` (só quando a pendência traz), e `{contato}` no primeiro fato; `descricaoProduto` = a do item da pendência mais recente da causa, só de NF-e e NFC-e, limpa e com até 300 caracteres, ou nula;
   - valores: `{cliente}` é o nome fantasia (ou a razão social), `{contato}` é o nome do contato, `{escritorio}` é o nome do escritório (todos do tipo `nome`); `{notas_i}` é `codigo` ("NF-e 18.204 e NF-e 18.211", até 8 notas e depois "e mais N"); `{qtd_i}` é `contagem`; `{valor_i}` é `dinheiro`; `{ncm_i}` e `{nbs_i}` são `codigo`;
4. chama `redigirComGuardas` (017). Qualquer falha dela já vira reserva;
5. acrescenta o rodapé fixo com o canal de atendimento do escritório (o da 016), quando existir, e devolve o rascunho.

**O que o servidor faz no envio:**

1. repete as conferências do rascunho (a tela não é confiável);
2. confere o texto final: `conferirTextoDoAviso` recusa CPF, CNPJ e chave de acesso, e texto vazio ou acima de 3.000 caracteres;
3. grava `aviso`, `aviso_item` e o evento `aviso.pedido`, e envia `{ avisoId, escritorioId, idRequisicao }` à fila `avisos`, tudo numa transação só (função `criar_aviso`). A mesma `Idempotency-Key` devolve o mesmo aviso;
4. responde 202.

**O que o worker faz** (`apps/worker/src/aviso/`):

1. lê o aviso pela função `contexto_do_envio_do_aviso`. Aviso que não está `pedido`, ou que já tem mensagem, é confirmado e termina;
2. procura uma mensagem já criada com a chave `aviso:{id}` (janela de falha entre criar a mensagem e gravar o ponteiro); se achar, só liga;
3. chama o `Mensageiro.enfileirar` com `tipo: "aviso_cliente"`, `destino: { contatoId }`, `preferencia` igual ao canal pedido, `assunto`, `texto` e `chaveDeduplicacao: "aviso:{id}"`;
4. liga o aviso à mensagem e apaga `aviso.texto` (função `ligar_aviso_a_mensagem`);
5. contato que não existe mais: o aviso vira `falhou` (`contato_removido`), sem repetir. Outra falha vira `ErroTemporario`, com a espera e o arquivo da fila da 004;
6. a rotina `varrer_avisos` (a cada 5 minutos, pela fila `rotinas`, nascendo desligada) reenfileira o aviso `pedido` com mais de 2 minutos, e passa para `falhou` (`nao_enfileirado`), apagando o texto, o que passa de 24 horas.

**Situação do aviso** que a API devolve: `pedido` (ainda não chegou ao Mensageiro) e, depois, a situação da `mensagem` (`na_fila`, `enviada`, `entregue`, `lida`, `caiu_para_email`, `falhou`, `descartada`). Um contato que deixou de receber avisos entre o pedido e o envio vira `descartada` pelo Mensageiro.

**O "avisado".** O estado da pendência (004) não muda. A 005 mostra "cliente avisado" lendo `GET /avisos?causaId=` (decisão 6). A pendência nova da mesma causa, detectada depois do aviso, não conta como avisada.

### Textos ao cliente

Um título e uma orientação por código da 004, escritos para quem emite a nota (nunca "peça ao cliente", nunca "o escritório decide"), sem nenhum algarismo, porque a guarda de saída da 017 recusa qualquer número. Estão no domínio (`packages/dominio/src/aviso/textos.ts`) e viram o `titulo` e a `orientacao` do `FatoParaIA`. O conteúdo exato dos 12 textos sai do passo 2 e passa pelo contador do piloto (decisão 4). Exemplos de tom:

| Código | Título ao cliente | Orientação ao cliente |
|---|---|---|
| `total_nao_fecha` | O total da nota não fecha com a soma dos itens | Peça ao responsável pelo sistema de emissão que some o imposto item por item e arredonde só no total |
| `desconto_fora_da_base` | O desconto não saiu da base do imposto | O sistema precisa abater o desconto antes de calcular o IBS e a CBS |
| `classificacao_incompativel` | Classificação do produto ou serviço não aceita | Corrija a classificação no cadastro do item e emita as próximas notas com ela |
| `arredondamento_um_centavo` | Diferença de arredondamento | Confira se o sistema arredonda por item ou pelo total |

### Casos de borda

| Caso | O que acontece |
|---|---|
| Nota sem análise (`espera` preenchido) | A tela mostra o motivo da espera e nenhum resultado. Não aparece como conforme |
| Nota `nao_apurado` | Lista os motivos, o que fazer e nenhum selo de conforme |
| `fora_da_reforma` | Aviso na tela e nenhuma pendência. Sem botão de avisar |
| Análise `simulado` | Todo valor derivado leva o rótulo "simulado" |
| Item `sem_grupo` ou `nao_apurado` | A coluna do motor mostra "não apurado" com o motivo, não zero |
| Nota de 990 itens | Linhas virtualizadas, filtro "só com diferença" e, se `pendenciasTruncadas` for maior que zero, o aviso da 004 |
| XML apagado | Sem DANFSe e sem "Baixar XML"; a tela diz quando foi apagado |
| Papel `leitura` | Vê dados e análise; não vê Baixar XML, DANFSe, Avisar nem as ações da pendência |
| Nota cancelada | Mostra a situação; sem botão de avisar nem de corrigir |
| Cliente pausado ou arquivado | Aviso recusado (`CLIENTE_INATIVO`) |
| Contato sem telefone e sem e-mail | Aparece desabilitado, com atalho para cadastrar (rota da 001) |
| WhatsApp desconectado | Botão de WhatsApp avisa que "sairá por e-mail" quando o contato tem e-mail, e fica desabilitado quando não tem |
| IA desligada, estourada ou fora do ar | Texto de reserva, com o selo "texto padrão" |
| Pessoa edita o texto e põe um CPF | O envio é recusado com a mensagem de dado pessoal |
| Mesmo contato e mesma causa em 24 horas | A tela avisa "já avisado hoje" e deixa enviar |
| Duplo clique em Enviar | Mesma `Idempotency-Key`: um aviso só |
| Contato apagado entre o pedido e o envio | Aviso `falhou` (`contato_removido`) |
| Conta suspensa depois do pedido | O Mensageiro descarta (016) e o aviso mostra `descartada` |

### Critérios de aceite

1. **Lado a lado:** a nota de 2 itens da rejeição 1091 (R$ 2.315,79 e R$ 690,52) mostra, por item, base, CBS e IBS declarados e do motor, o total, a pendência `total_nao_fecha` com a orientação e a memória do item. Valores em R$ 1.234,56, datas em dd/MM/yyyy e alíquota em 0,90%.
2. **Não apurado nunca é conforme:** um teste percorre os 15 motivos de `MOTIVOS_NAO_APURADO` e confere que a tela mostra o motivo e o que fazer, e nenhum selo de conforme. Nota com `espera` mostra o motivo da espera.
3. **Simulado:** com `simulado = true`, todo valor do motor tem o rótulo "simulado".
4. **Maior caso:** a nota de 990 itens abre com no máximo 50 linhas montadas, o filtro "só com diferença" funciona e o aviso de pendências truncadas aparece.
5. **Ações:** corrigir, ignorar (motivo da lista) e reabrir saem da tela pelas rotas da 004. `leitura` não vê os botões e recebe 403 se chamar. Conta suspensa mostra "somente leitura".
6. **XML:** "Baixar XML" usa `GET /notas/{id}/xml`, deixa `nota.xml_baixado`, e com o XML apagado a tela diz a data e esconde o botão. `leitura` não vê o botão.
7. **DANFSe:** NFS-e com XML gera o PDF no navegador. O teste de ponta a ponta confere que o XML só foi pedido à origem do Conforma e ao Storage (nenhum terceiro). NF-e e NFC-e não têm a aba.
8. **CPF:** por padrão o PDF não contém o CPF fictício da amostra (texto extraído do PDF). "Mostrar CPF" só existe para dono e analista, grava `nota.cpf_exibido` e regera o PDF com o CPF.
9. **Trilha:** abrir o detalhe grava `nota.vista` uma vez por pessoa e nota a cada 15 minutos; o aviso grava `aviso.pedido`; nenhuma linha da trilha tem nome, valor ou texto.
10. **Rascunho:** com a IA ligada, o texto vem da IA com origem `ia`. Com a IA desligada, sem chave, fora do ar, acima do teto ou com saída recusada, vem a reserva com origem `reserva`, o motivo e o selo "texto padrão".
11. **Marcadores:** `{cliente}`, `{escritorio}` e `{notas_N}` são obrigatórios; texto da IA com dígito, número por extenso ou marcador desconhecido cai na reserva; o texto final tem os valores no formato pt-BR e as notas citadas, também na reserva.
12. **Corpo para a IA:** o teste captura o pedido e o corpo que iria à OpenAI e prova: nenhum nome de cliente, contato ou escritório, nenhum CPF, CNPJ, e-mail, telefone, chave ou XML; descrição só de NF-e e NFC-e, com até 300 caracteres e sem sequência de 8 ou mais dígitos; NFS-e com `descricaoProduto` nula.
13. **Revisão:** nenhum aviso é criado sem `POST /avisos`. Texto final com CPF, CNPJ ou chave de acesso é recusado com 422 `TEXTO_COM_DADO_PESSOAL`, e nada é gravado.
14. **Recusas de regra:** contato com `recebeAvisos = false` recebe 422 `CONTATO_NAO_RECEBE_AVISOS`; sem canal possível, `CONTATO_SEM_CANAL`; cliente pausado ou arquivado, `CLIENTE_INATIVO`; causa sem pendência aberta, `NADA_PARA_AVISAR`; conta suspensa, `CONTA_SUSPENSA`; mais de 5 itens, 400 do Zod. Nada é enfileirado em nenhuma delas.
15. **Envio:** o aviso nasce `pedido` e, depois do worker, tem uma `mensagem` do tipo `aviso_cliente`. Com o WhatsApp desconectado a mensagem cai para o e-mail e o aviso mostra `caiu_para_email`. O horário que o Mensageiro deu aparece em `agendadaPara`.
16. **Idempotência:** a mesma `Idempotency-Key` duas vezes cria um aviso; a mesma mensagem da fila duas vezes cria uma mensagem; a falha entre criar a mensagem e gravar o ponteiro não duplica.
17. **Varredura:** aviso `pedido` há mais de 2 minutos é reenfileirado; há mais de 24 horas vira `falhou` e o texto é apagado.
18. **Histórico:** `GET /avisos` filtra por cliente, causa e nota; o texto aparece no detalhe por 90 dias e depois vem nulo; `leitura` recebe 403.
19. **Isolamento:** RLS nas tabelas novas; o escritório A não vê aviso, dados de nota nem trilha do B; causa, contato ou cliente de outro escritório devolve 404.
20. **LGPD:** a sonda (CPF, nome de contato, telefone, e-mail, texto do aviso e descrição fictícios) não aparece em log de rota, em log do worker, em `evento_auditoria` nem em `aviso` depois do envio.
21. **Textos ao cliente:** todo código da 004 tem título e orientação ao cliente; nenhum tem algarismo; nenhum fala com o contador; o teste quebra quando a 004 ganhar código novo sem texto.
22. **CSP:** o DANFSe funciona com a CSP nova, e o teste da CSP prova que `unsafe-eval` não entrou em produção.
23. **Contrato:** `contrato.test.ts` percorre as rotas novas e confere `definirRota`, papel, limite e Zod estrito.
24. **Acessibilidade:** axe sem violação nas duas telas; a tabela lado a lado, o seletor de itens e o editor funcionam só com o teclado; diferença nunca é indicada só por cor.

### Contratos congelados

**Páginas** (a 005, a 007 e a 013 só linkam para elas)

```
/notas/{notaId}                                          detalhe da nota
/clientes/{clienteId}/avisar?causaId={uuid}&notaId={uuid}   causaId e notaId opcionais; causaId pode repetir (até 5)
```

**Domínio** (`packages/dominio/src/aviso/`, puro: sem banco, sem relógio, sem env)

```ts
import type { CodigoDePendencia } from "@conforma/dominio/analise";
import type { Marcador, PedidoDeTexto, ValorMarcador } from "@conforma/dominio/redacao";

export const TETO_DE_ITENS_DO_AVISO = 5;
export const TETO_DE_NOTAS_CITADAS = 8;
export const TAMANHO_MAXIMO_DA_DESCRICAO = 300;       // o mesmo da guarda de entrada da 017
export const TAMANHO_MAXIMO_DO_TEXTO_DO_AVISO = 3000;

/** Um texto por código do catálogo da 004; sem algarismo; escrito para o cliente. */
export const TEXTOS_AO_CLIENTE: Record<CodigoDePendencia, { titulo: string; orientacao: string }>;

export type ItemParaOPedido = {
  codigo: CodigoDePendencia;
  campos: string[];
  notas: { rotulo: string }[];                         // "NF-e 18.204", em ordem; o total pode passar de 8
  valorEmJogo: string | null;                          // Decimal em reais; null = não mensurado
  ncm: string | null; nbs: string | null;
  descricao: string | null;                            // só NF-e e NFC-e; ainda sem limpeza
};
export function montarPedidoDoAviso(p: {
  cliente: string; contato: string; escritorio: string; itens: ItemParaOPedido[];
}): { pedido: PedidoDeTexto; valores: Record<Marcador, ValorMarcador> };

export function formatarListaDeNotas(rotulos: string[], limite: number): string;   // "NF-e 18.204 e NF-e 18.211"; acima do limite, "... e mais N"
export function limparDescricao(texto: string | null): string | null;              // tira sequência de 8 ou mais dígitos, e-mail e excesso; corta em 300
export function conferirTextoDoAviso(texto: string):
  { ok: true } | { ok: false; motivo: "vazio" | "longo" | "cpf" | "cnpj" | "chave_de_acesso" | "sequencia_longa" };
export function assuntoDoAviso(escritorio: string): string;                         // "Conferência das suas notas fiscais · {escritorio}"
export function rodapeDoAviso(canalDeAtendimento: string | null): string | null;
```

**Navegador** (`apps/web/shared/danfse/`)

```ts
export function mascararCpfDoXml(xml: string): string;       // troca o conteúdo dos elementos CPF por 11 posições mascaradas
export function gerarDanfse(xml: string, opcoes: { situacao: "valida" | "cancelada" }): Promise<Uint8Array>;  // PDF
```

**Banco** (migrações `20261127300000_aviso_*.sql`). RLS ligada, sem política de escrita para `authenticated`, `GRANT select` por coluna.

```sql
create type public.situacao_aviso as enum ('pedido', 'enfileirado', 'falhou');

aviso       (id uuid pk, escritorio_id uuid, cliente_id uuid, contato_id uuid null,         -- null se o contato foi apagado
             canal_pedido canal_mensagem, assunto text,
             texto text null,                                                                -- transitório: apagado ao virar mensagem
             origem_texto text check (origem_texto in ('ia', 'reserva')), editado bool,
             modelo text null, motivo_reserva text null,
             id_requisicao text, situacao situacao_aviso, motivo_falha text null,
             mensagem_id uuid null, criado_por uuid, criado_em timestamptz, enfileirado_em timestamptz null,
             unique (escritorio_id, id_requisicao))
aviso_item  (aviso_id uuid, causa_id uuid, escritorio_id uuid, codigo text, notas_total int,
             nota_ids uuid[] null,                                                           -- null = todas as notas abertas da causa até criado_em
             primary key (aviso_id, causa_id))
```

- Fila nova `avisos`, com a mensagem `{ avisoId, escritorioId, idRequisicao }`. O `pgmq.create('avisos')`, a lista `privado.fila_conhecida`, a limpeza do arquivo das filas (`a_avisos`) e o nome em `FILAS` do worker entram em a base do piloto (commit do coordenador antes das frentes paralelas). A 006 não redefine nenhum deles.
- Rotina `varrer_avisos` (pg_cron, a cada 5 minutos, pela fila `rotinas`), desligada até o deploy validado.
- `aviso.texto` não entra no `GRANT select`. O texto enviado sai pela função de detalhe, lendo a `mensagem` (016).

Funções (a lógica em `privado.*`; o wrapper `public.*` é `security definer`, com `set search_path = ''`, `revoke` de `public` e `anon`):

| Função pública | Quem executa | Comentário |
|---|---|---|
| `dados_da_nota(p_nota)` | `authenticated` (todo papel) | `rpc:` projeção segura de `nota.lida`; grava `nota.vista` (dedupe de 15 minutos); nulo se a nota não é visível |
| `registrar_cpf_exibido(p_nota)` | `authenticated` (dono, analista) | `rpc:` grava `nota.cpf_exibido` |
| `contexto_do_aviso(p_cliente, p_contato, p_itens jsonb)` | `authenticated` (dono, analista) | `rpc:` confere cliente, contato e causas; devolve pendências, notas, descrições de NF-e, nomes, canais do contato, situação do WhatsApp e canal de atendimento. Nulo se algo não é visível |
| `avisadas_recentemente(p_contato, p_itens jsonb)` | `authenticated` (dono, analista) | `rpc:` quantas pendências já foram avisadas a este contato nas últimas 24 horas |
| `criar_aviso(p_cliente, p_contato, p_canal, p_assunto, p_texto, p_origem, p_editado, p_modelo, p_motivo_reserva, p_itens jsonb, p_id_requisicao)` | `authenticated` (dono, analista) | `rpc:` valida de novo, grava, audita (`aviso.pedido`) e envia à fila `avisos`, na mesma transação; idempotente pela requisição |
| `listar_avisos(p_cliente, p_causa, p_nota, p_situacao, p_pagina, p_por_pagina)` | `authenticated` (dono, analista) | `rpc:` avisos com a situação derivada da mensagem |
| `detalhe_do_aviso(p_aviso)` | `authenticated` (dono, analista) | `rpc:` o aviso e o texto da `mensagem` (nulo depois de 90 dias) |
| `contexto_do_envio_do_aviso(p_aviso)` | só `service_role` | o que o worker lê |
| `mensagem_do_aviso(p_aviso)` | só `service_role` | acha a mensagem pela chave `aviso:{id}` |
| `ligar_aviso_a_mensagem(p_aviso, p_mensagem)` | só `service_role` | liga, marca `enfileirado` e apaga `texto` |
| `marcar_aviso_falhou(p_aviso, p_motivo)` | só `service_role` | marca `falhou` e apaga `texto` |
| `avisos_sem_mensagem(p_limite)` | só `service_role` | a varredura |

**API** (contrato em `apps/web/shared/contratos/v1-aviso.ts`; `v1.ts`, `v1-entrada.ts`, `v1-analise.ts`, `v1-whatsapp.ts` e `v1-ia.ts` não mudam)

```ts
import { z } from "zod";
import type { Decimal } from "@conforma/dominio/motor";
import type { CodigoDePendencia } from "@conforma/dominio/analise";
import type { PedidoDeTexto } from "@conforma/dominio/redacao";
import { CANAIS_MENSAGEM, type CanalMensagem } from "./v1-whatsapp";

export const TETO_DE_ITENS_DO_AVISO = 5;
export const SITUACOES_DO_AVISO = [
  "pedido", "na_fila", "enviada", "entregue", "lida", "caiu_para_email", "falhou", "descartada",
] as const;
export const ORIGENS_DO_TEXTO = ["ia", "reserva"] as const;
export const MOTIVOS_DE_REGRA_DO_AVISO = [
  "CONTATO_NAO_RECEBE_AVISOS", "CONTATO_SEM_CANAL", "CLIENTE_INATIVO",
  "NADA_PARA_AVISAR", "TEXTO_COM_DADO_PESSOAL",
] as const;
export type SituacaoDoAviso = (typeof SITUACOES_DO_AVISO)[number];

const pagina = z.coerce.number().int().min(1).default(1);
const porPagina = z.coerce.number().int().min(1).max(100).default(20);

/* ---------- Entradas ---------- */

const itemDoAviso = z.strictObject({
  causaId: z.uuid(),
  notaIds: z.array(z.uuid()).min(1).max(200).optional(),   // sem a lista, vale a causa inteira
});
export const rascunhoDoAvisoEntrada = z.strictObject({
  clienteId: z.uuid(),
  contatoId: z.uuid(),
  canal: z.enum(CANAIS_MENSAGEM),
  itens: z.array(itemDoAviso).min(1).max(TETO_DE_ITENS_DO_AVISO)
    .refine((l) => new Set(l.map((i) => i.causaId)).size === l.length, { message: "causa_repetida" }),
});
export const enviarAvisoEntrada = rascunhoDoAvisoEntrada.extend({
  assunto: z.string().trim().min(1).max(150),
  texto: z.string().trim().min(1).max(3000),
  origemDoTexto: z.enum(ORIGENS_DO_TEXTO),                // informativo: não autoriza nada
  editado: z.boolean(),
});
export const listarAvisosConsulta = z.strictObject({
  clienteId: z.uuid().optional(), causaId: z.uuid().optional(), notaId: z.uuid().optional(),
  situacao: z.enum(SITUACOES_DO_AVISO).optional(), pagina, porPagina,
});
export const semCorpo = z.strictObject({});

/* ---------- Respostas ---------- */

export type ItemDaNota = {
  n: number;
  descricao: string | null;                       // só NF-e e NFC-e, até 300 caracteres
  ncm: string | null; nbs: string | null; cfop: string | null;
  quantidade: Decimal | null; unidade: string | null;
  cst: string | null; cClassTrib: string | null;
  componentes: { vProd: Decimal; vFrete: Decimal; vSeg: Decimal; vOutro: Decimal; vDesc: Decimal;
                 vICMS: Decimal; vFCP: Decimal; vPIS: Decimal; vCOFINS: Decimal };
};
export type DadosDaNota = {
  notaId: string;
  ambiente: "producao" | "homologacao";
  emitente: { cnpj: string; razaoSocial: string; uf: string | null; municipioIbge: string | null;
              regime: "simples" | "normal" | "mei" | "nao_informado" };
  destinatario: { tipo: "cnpj" | "cpf" | "exterior" | "ausente"; cnpj: string | null;
                  uf: string | null; municipioIbge: string | null };   // CPF nunca
  municipioFatoGerador: string | null;
  itens: ItemDaNota[];
  nfse: { cIndOp: string | null; cLocalidadeIncid: string | null; cTribNac: string | null; opSimpNac: string | null;
          vServ: Decimal; vDescIncond: Decimal; vISSQN: Decimal; vPIS: Decimal; vCOFINS: Decimal;
          vIBSTot: Decimal | null; municipioPrestador: string | null; municipioTomador: string | null;
          municipioPrestacao: string | null } | null;
  danfse: { disponivel: boolean; motivo: "nao_e_nfse" | "xml_apagado" | null;
            situacao: "valida" | "cancelada"; xmlApagadoEm: string | null };
};

export type ItemDoRascunho = {
  causaId: string; codigo: CodigoDePendencia; titulo: string;
  notas: string[];                                 // rótulos "NF-e 18.204", até 8
  notasTotal: number;
};
export type RascunhoDoAviso = {
  texto: string;                                   // valores preenchidos, rodapé incluído, pronto para editar
  assunto: string;
  origem: "ia" | "reserva"; motivo: string | null; modelo: string | null;   // do TextoRedigido da 017
  canal: CanalMensagem;                            // o que o Mensageiro usaria agora (pode diferir do pedido)
  itens: ItemDoRascunho[];
  avisadasRecentemente: number;
  pedidoParaIA: PedidoDeTexto;                     // para "ver o que a IA recebeu": marcadores, nunca valores
};

export type ItemDoAviso = {
  causaId: string; codigo: CodigoDePendencia; titulo: string; notasTotal: number;
  escopo: "causa" | "notas";
};
export type Aviso = {
  id: string; clienteId: string; clienteNome: string;
  contatoId: string | null; contatoNome: string | null;
  situacao: SituacaoDoAviso; motivoDaFalha: string | null;
  canalPedido: CanalMensagem; canal: CanalMensagem | null;
  destinoMascarado: string | null;
  origemDoTexto: "ia" | "reserva"; editado: boolean; modelo: string | null;
  itens: ItemDoAviso[];
  pedidoPor: { usuarioId: string; nome: string };
  criadoEm: string; agendadaPara: string | null; enviadaEm: string | null;
};
export type AvisoComTexto = Aviso & { texto: string | null };   // nulo depois de 90 dias

/* ---------- Rotas ---------- */

export const ROTAS_V1_AVISO = {
  dadosDaNota: (id: string) => `/api/v1/notas/${id}/dados`,       // GET → DadosDaNota (grava nota.vista)
  cpfExibido: (id: string) => `/api/v1/notas/${id}/cpf-exibido`,  // POST semCorpo (dono, analista) → 204
  rascunho: "/api/v1/avisos/rascunho",                            // POST rascunhoDoAvisoEntrada → RascunhoDoAviso
  avisos: "/api/v1/avisos",                                       // GET listarAvisosConsulta → lista de Aviso · POST enviarAvisoEntrada (Idempotency-Key) → 202 Aviso
  aviso: (id: string) => `/api/v1/avisos/${id}`,                  // GET → AvisoComTexto
} as const;
```

- Recusa de regra de negócio é 422 `REGRA_DE_NEGOCIO` com `detalhes: [{ campo, codigo }]`, código de `MOTIVOS_DE_REGRA_DO_AVISO`; conta suspensa devolve `CONTA_SUSPENSA` (008). Nota, causa, contato ou cliente de outro escritório devolve 404.
- Valores em reais saem como `Decimal` em texto; a tela formata como R$ 1.234,56. Datas saem em ISO; a tela formata dd/MM/yyyy.
- Lista usa o envelope `RespostaLista<T>` do `v1.ts`.

**Rotas reaproveitadas, sem mudança:**

| Rota | De quem | Para que a 006 usa |
|---|---|---|
| `GET /notas/{id}/analise` | 004 | Valores, memória, pendências, não apurado, versão do motor e histórico |
| `POST /pendencias/{id}/corrigir`, `/ignorar` e `/reabrir` | 004 | Ações da pendência na tela da nota |
| `GET /analise/catalogo` | 004 | "O que fazer" de cada motivo de não apurado |
| `GET /causas` e `GET /causas/{id}` | 004 | Escolher os itens do aviso |
| `GET /notas/{id}/xml` | 003 | Baixar o XML e alimentar o DANFSe (com trilha) |
| `GET /clientes/{id}`, `GET /clientes/{id}/contatos`, `POST /clientes/{id}/contatos` | 001 | Cliente e contato do aviso |
| `GET /whatsapp` | 016 | Se o número está conectado |
| `GET /ia` | 017 | Se a IA está ligada e o tom |
| `GET /mensagens` | 016 | Não é usada pela 006; o histórico do aviso tem rota própria |

**Código da 017 e da 016 usado como está:** `redigirComGuardas` (`apps/web/server/redacao.ts`), `escolherCanal` e `mascararTelefone` (`@conforma/dominio/mensagem`) e `Mensageiro.enfileirar` (no worker).

**Worker** (`apps/worker/src/aviso/`)

```ts
const esquemaDoAviso = z.strictObject({
  avisoId: z.uuid(), escritorioId: z.uuid(), idRequisicao: z.string().max(100),
});
// fila `avisos`; rotina (fila `rotinas`): "varrer_avisos"
```

### Testes esperados

- **Domínio** (`packages/dominio/src/aviso`):
  - `TEXTOS_AO_CLIENTE` completo para todos os códigos da 004, sem algarismo e sem "peça ao cliente";
  - `montarPedidoDoAviso`: obrigatórios, um fato por causa, `{notas_i}` dentro do título, `{valor_i}` só com valor, `{contato}` só no primeiro fato, `valores` para todo marcador, NFS-e com descrição nula;
  - `formatarListaDeNotas`: uma, duas, oito e nove notas;
  - `limparDescricao`: EAN, CPF, e-mail, texto de 400 caracteres;
  - `conferirTextoDoAviso`: CPF com e sem máscara, CNPJ, chave de 44 dígitos solta e em grupos, número de nota e R$ 1.234,56 passam, telefone formatado passa;
  - o pedido montado passa na `conferirEntrada` da 017, e a reserva passa os obrigatórios.
- **Navegador:** `mascararCpfDoXml` com a amostra oficial de NFS-e e um CPF fictício (tomador, intermediário e prestador pessoa física); o resultado não contém o CPF e continua XML válido.
- **DANFSe** (integração, `.wasm` de verdade): amostra de NFS-e gera PDF; o texto extraído não tem o CPF fictício; "Mostrar CPF" o traz de volta; XML acima de 5 MiB é recusado antes do WASM.
- **Serviço e rotas:** papel (`leitura` não avisa), limites (`rascunho_de_aviso` e `aviso`), Zod estrito (campo extra é 400, seis itens é 400, causa repetida é 400), as cinco recusas de regra, conta suspensa, 404 entre escritórios, `Idempotency-Key`, `redigirComGuardas` com o adaptador falso (IA, reserva e teto), o corpo capturado da IA, e `contrato.test.ts` com as rotas novas.
- **Worker:** mensagem repetida cria uma mensagem; falha entre criar e ligar não duplica; contato removido vira `falhou`; `ErroTemporario` em falha do Mensageiro; varredura reenfileira e depois marca `falhou`; sonda de log.
- **Telas** (componente e axe): lado a lado com diferença, sem diferença, sem grupo, não apurado e simulado; nota de 990 itens; leitura sem botões; aviso com IA, com reserva, editado, com WhatsApp caído e com contato que não recebe avisos.
- **pgTAP** (faixa 70 a 74; a 62 a 69 é da 004):
  - `70_aviso_isolamento`: tabelas novas, A não vê B, `leitura` não lê `aviso`;
  - `71_aviso_papeis_e_grants`: nenhuma escrita direta, `texto` fora do `GRANT`, `rpc:` nas funções de `authenticated`, funções de `service_role` fechadas;
  - `72_aviso_criar`: idempotência, as recusas, envio à fila na mesma transação, auditoria sem texto nem nome;
  - `73_aviso_nota_e_trilha`: `dados_da_nota` sem CPF, `nota.vista` com dedupe de 15 minutos, `nota.cpf_exibido` só para dono e analista;
  - `74_aviso_worker_e_varredura`: ligar à mensagem apaga o texto, varredura, falha e texto apagado.
- **e2e** (pela tela, com os motores de verdade só no que a 004 já prova): abrir a nota da rejeição 1091, ver o lado a lado, avisar o cliente com a IA falsa, editar, enviar com o Mensageiro e ver o aviso virar `na_fila`; baixar o XML e ver o DANFSe de uma NFS-e; papel `leitura`.

### Fronteira de arquivos

- **Escreve:**
  - `packages/dominio/src/aviso/**`
  - `apps/web/shared/contratos/v1-aviso.ts`
  - `apps/web/shared/danfse/**` (módulo do gerador; a 009 passa a reusar)
  - `apps/web/server/aviso/**` (portas, serviço e dependências reais, como em `server/plano`) e `apps/web/adapters/supabase/repositorio-aviso.ts`
  - `apps/web/app/api/v1/avisos/**`, `apps/web/app/api/v1/notas/[id]/dados/**` e `apps/web/app/api/v1/notas/[id]/cpf-exibido/**`
  - `apps/web/features/nota/**` e `apps/web/features/aviso/**` (cada uma com `ui`, `hooks`, `api` e `model`)
  - `apps/web/app/(logado)/notas/[id]/**` e `apps/web/app/(logado)/clientes/[id]/avisar/**`
  - `apps/worker/src/aviso/**`
  - `deploy/danfse/**` (script de build do WASM e `VERSAO.json` com tag, commit e SHA-256) e a licença do gerador em `apps/web/public/danfse/LICENSE`
  - `supabase/migrations/20261127300000_aviso_*.sql` e `supabase/testes/70_*` a `74_*`
  - `e2e/nota-*.spec.ts` e `e2e/aviso-*.spec.ts`
- **Pontos de contato pequenos, listados no PR:**
  - `apps/web/server/csp.ts` e o teste dela: `'wasm-unsafe-eval'` em `script-src`, `worker-src 'self'` e `blob:` em `frame-src` (da 001; decisão 11);
  - as duas regras novas de `apps/web/server/limites.ts` já entram em a base do piloto (commit do coordenador antes das frentes paralelas); a 006 não escreve no arquivo;
  - uma linha em `apps/worker/src/modulos.ts` para registrar o módulo;
  - `apps/web/adapters/supabase/tipos-banco.ts` (tipos gerados das funções e tabelas novas);
  - `.gitignore`, o `package.json` do `apps/web` (script `danfse:build`) e o workflow de CI que confere o SHA-256 do `.wasm`;
  - a fila `avisos`, `privado.fila_conhecida`, a limpeza do arquivo das filas e `FILAS` do worker vêm em a base do piloto (commit do coordenador antes das frentes paralelas) (decisão 10).
- **Não escreve:** `packages/dominio/src/{analise,redacao,mensagem,motor,nota}/**`, `apps/web/server/{analise,ia,whatsapp,plano,entrada}/**`, `apps/web/server/redacao.ts`, `apps/worker/src/{analise,mensagens,entrada,cobranca}/**`, `apps/worker/src/fila.ts`, `v1.ts`, `v1-entrada.ts`, `v1-analise.ts`, `v1-whatsapp.ts`, `v1-ia.ts`, as rotas de outra frente, a lista de notas e o painel (005), o relatório (007), `apps/web/features/{clientes,whatsapp,conexoes}/**`.
- **Pasta compartilhada:** `apps/web/app/(logado)/notas/` e `apps/web/app/(logado)/clientes/[id]/` podem ter arquivos da 005. A 006 só escreve `notas/[id]/` e `clientes/[id]/avisar/`, e nenhum arquivo é comum.
- **Ordem com as frentes paralelas:**
  - a 006 só começa as rotas e as telas com o PR do contrato da 004 na `main` (`v1-analise.ts` e `tipos.ts`). Até lá ela trabalha com fixtures tipadas por `AnaliseDaNota`, `Causa` e `Pendencia`;
  - a 005 precisa só dos dois endereços de página e de `GET /avisos?causaId=` para o selo "cliente avisado";
  - a 007 não depende da 006.
- O texto da 004 cita `apps/web/app/(app)/**`; a pasta real das telas é `apps/web/app/(logado)/`. A 006 usa a real.

### Decisões para o Alberto

Enquanto a decisão não vem, vale o comportamento seguro da coluna do meio.

| # | Decisão | Comportamento seguro até a resposta (e recomendação) | Responsável | Resposta e data |
|---|---|---|---|---|
| 1 | DANFSe no navegador (WASM) ou em container na rede privada? E o módulo do gerador nasce na 006 ou espera a 009? | Navegador, como diz a 000, condicionado ao teste do passo 1; se o WASM não servir, a 006 entrega tudo menos o DANFSe e volta a você com o plano B (container). O módulo nasce na 006 e a 009 reusa. **Recomendo isso** | Alberto | |
| 2 | CPF no DANFSe: mascarar no navegador antes do gerador, com "Mostrar CPF" só para dono e analista e trilha? | Sim. Se o gerador não aceitar o CPF mascarado, o DANFSe só abre depois de um clique de confirmação que também fica na trilha. A máscara no servidor fica fora do MVP. **Recomendo isso** | Alberto | |
| 3 | A descrição da NFS-e vai para a IA? A 003 não a guarda (decisão de LGPD dela), então hoje ela não existe no banco | Vai nula: só NF-e e NFC-e levam descrição. Reler da NFS-e exigiria o web ou o worker ler o XML na hora do aviso, ou a 003 passar a guardar texto livre (o risco que ela quis evitar). **Recomendo manter nula no MVP** e rever com o piloto | Alberto | |
| 4 | Textos ao cliente próprios da 006, em vez do título e da orientação do catálogo da 004 | A 006 escreve os 12 (sem algarismo) e o contador do piloto confere na primeira rodada. A orientação da 004 fala com o contador e iria crua para o cliente na reserva. **Recomendo isso** | Alberto, com o contador do piloto | |
| 5 | Pedido de mudança no contrato da 017: campos opcionais `publico` ("quem emite as notas" ou "dono da empresa") e `curto` no `PedidoDeTexto`, para os dois controles do protótipo ("Escrever para" e "Reescrever mais curto") | Fora do MVP: a tela sai sem os dois controles, e a pessoa edita à mão. **Recomendo adiar** até o piloto mostrar quantos avisos são editados e por quê; a mudança é aditiva e a 017 muda o prompt dela | Alberto | Adiado: a tela sai sem "Escrever para" e "Reescrever mais curto"; volta com o dado do piloto. Coordenador, 25/11/2026 |
| 6 | "Cliente avisado" como selo à parte (tabela `aviso`), sem novo estado na pendência da 004 | Selo à parte, lido por `GET /avisos?causaId=`; a 005 mostra se quiser. A pendência nova da causa, depois do aviso, não conta como avisada. **Recomendo isso** | Alberto | |
| 7 | Máximo de 5 causas por aviso | 5, porque o texto da IA tem teto de 1.200 caracteres. É proposta: o piloto mede quantas vezes o texto cai na reserva por tamanho. **Recomendo 5 e ajustar com dado** | Alberto | |
| 8 | "Só copiar o texto" fica no navegador, sem gravar aviso nem marcar "avisado" | Sim. Não dá para saber se a pessoa mandou. **Recomendo isso** | Alberto | |
| 9 | Trilha: gravar já `nota.vista`, `nota.cpf_exibido` e `aviso.pedido` e deixar a tela da trilha para depois | Grava agora; o dono lê pela política da 001; sem tela. **Recomendo isso** | Alberto | |
| 10 | Fila nova `avisos` (muda a lista fechada de filas, ponto de contato com a 001 e a 003) em vez de a rotina de 1 minuto sem fila | Fila nova, com a migração repetindo a lista inteira de filas vigente mais `avisos`. A rotina de varredura continua como rede de segurança. **Recomendo a fila** | Alberto | Fila nova, criada na base do piloto junto com a fila `relatorios` da 007, para as duas specs não redefinirem a mesma lista. Coordenador, 25/11/2026 |
| 11 | CSP: `'wasm-unsafe-eval'` em `script-src`, `worker-src 'self'` e `blob:` em `frame-src` | Entram só com o DANFSe aprovado (decisão 1), com teste que impede `unsafe-eval` em produção. **Recomendo isso**, porque é a forma estreita de liberar WebAssembly | Alberto | |
| 12 | Quem avisa: dono e analista enviam e veem o histórico; `leitura` vê a nota e a análise, mas não avisa, não baixa XML e não vê o histórico dos avisos | Assim. Alternativa: só o dono avisa sobre o que "bloqueia" (espelha a decisão 13 da 004). **Recomendo dono e analista** | Alberto | Dono e analista avisam; `leitura` não. Segue a resposta da 004 sobre ignorar. Alberto, 25/11/2026 |

**Pedidos de mudança no contrato de outra spec:** só o da decisão 5, na 017 (aditivo e opcional, adiado). Na 004, na 016 e na 003 não há pedido: a 006 trabalha com `AnaliseDaNota` como está, trata `memoriaDeCalculo` (que é `unknown`) como árvore genérica e lê o resto de `nota.lida` por função própria. Se a 004 vier a tipar a memória do motor, a tela ganha o detalhe sem mudar o contrato daqui.

## Fase 2 — Exploração

Achados da codebase em 24/11/2026:

- **O que já existe e se reaproveita**
  - `redigirComGuardas` (`apps/web/server/redacao.ts`) aplica configuração, teto, as duas guardas, o prazo de 15 s, a reserva e o preenchimento, e nunca falha por causa da IA. Exige um valor para cada marcador do pedido; faltar é erro de quem chama.
  - A reserva (`textoDeReserva`) imprime `- {titulo}: {orientacao}` por fato e acrescenta "Referência: ..." para obrigatório que não estiver no texto. Por isso as notas vão dentro do título.
  - `preencher` formata dinheiro, data, contagem e código, e troca marcador numa passada só.
  - O `Mensageiro` de verdade vive no worker (`criarMensageiro`, entregue em `base.mensageiro`). O web não tem Mensageiro: o teste da 016 grava a mensagem e enfileira por conta própria, só para telefone avulso. É por isso que o aviso precisa de um módulo no worker.
  - `existeIgualAnterior` da 016 deduplica por destino e chave em 24 horas, e `descartada` não conta. A chave `aviso:{id}` torna cada aviso único e deixa o aviso repetido a cargo da tela.
  - O envio já descarta por `conta_suspensa` e por `nao_recebe_avisos`, e cai para o e-mail quando o WhatsApp não está conectado.
  - `GET /whatsapp` e `GET /ia` são abertas a qualquer membro, então a tela do aviso lê a conexão e o tom sem rota nova.
  - `baixar_xml_da_nota` já grava `nota.xml_baixado` e devolve o caminho; `urlDoXml` assina por 60 s.
  - `evento_auditoria` só é lida pelo dono; quem grava são os gatilhos e as funções.
  - O corpo do pedido da 017 recusa descrição acima de 300 caracteres e sequências de dígitos de 10 a 13 posições com separador; a descrição precisa ser limpa antes, senão o aviso inteiro cai na reserva.
- **O que falta e vira trabalho da 006**
  - A `AnaliseDaNota` não traz classificação, descrição, emitente nem regime: função `dados_da_nota`.
  - O gerador de DANFSe da Receita é um serviço HTTP em Go; o build WASM aparece só numa frase do README. A função exposta ao JavaScript não está documentada (passo 1).
  - A CSP não libera WebAssembly nem Web Worker, e `frame-src` não aceita `blob:`.
  - A 009 (ferramentas grátis) ainda não tem spec e precisaria do mesmo gerador.
  - A lista de filas é fechada em `privado.fila_conhecida`.
- **Para evitar**
  - `formatarMoeda(valor: number)` de `shared/lib/formatacao.ts` passa por `number`: não serve para dinheiro. O valor da tela é `Decimal` em texto e a formatação é por inteiros (`BigInt`), como a 004.
  - O catálogo da 004 diz "Peça ao cliente...": nunca vai direto para o texto ao cliente.
  - Uma feature não importa outra por dentro: `features/nota` e `features/aviso` conversam só por `shared/` e pela API.
  - Nome de pasta: `(logado)`, não `(app)`.
- **A resolver na implementação**
  - O nome da função e o formato de entrada e saída do WASM do gerador, e se ele aceita CPF com asteriscos (passo 1).
  - Se o gerador exige o `canhoto` ou ignora o valor da situação para nota cancelada.
  - O formato exato de `memoriaDeCalculo` com amostras reais da 004; até lá, árvore genérica.

## Fase 3 — Plano + TDD  [PORTÃO 2: aprovado pelo Alberto em 25/11/2026]

| # | Passo | Teste vermelho primeiro | Quem |
|---|---|---|---|
| 0 | **Contrato e fixtures:** `v1-aviso.ts`, os endereços das páginas, fixtures tipadas por `AnaliseDaNota`, `Causa` e `Pendencia`, e as páginas vazias que só montam a feature. Libera as telas para trabalhar sem a 004 pronta | Zod estrito e `contrato.test.ts` das rotas novas (ainda sem lógica) | dev-backend |
| 1 | **Teste do WASM do gerador:** compilar a tag fixada, achar a função exposta, medir tamanho e tempo, e ver se aceita CPF mascarado. Decide a decisão 1 e a 2 | Integração: amostra de NFS-e vira PDF; texto do PDF sem o CPF fictício | dev-frontend, ci-cd |
| 2 | **Domínio do aviso:** textos ao cliente, `montarPedidoDoAviso`, lista de notas, limpeza da descrição, conferência do texto final | Lista de testes do domínio; o pedido passa na `conferirEntrada` da 017 | dev-backend |
| 3 | **Banco:** tabelas, funções, fila `avisos`, trilha e varredura | pgTAP 70 a 74 | banco-supabase |
| 4 | **Serviço e rotas:** dados da nota, CPF exibido, rascunho, envio e histórico, com os limites novos | Papel, limite, Zod estrito, as cinco recusas, idempotência, corpo capturado da IA | dev-backend |
| 5 | **Worker:** consumidor da fila `avisos`, varredura, módulo registrado | Mensagem repetida, falha no meio, contato removido, sonda de log | dev-backend |
| 6 | **Tela do detalhe da nota:** lado a lado, memória, pendências com ações, não apurado, histórico, "Baixar XML" | Componente e axe: com diferença, sem diferença, não apurado, simulado, 990 itens, `leitura` | dev-frontend |
| 7 | **DANFSe na tela:** módulo `shared/danfse`, máscara de CPF, Web Worker, build reproduzível e CSP | Máscara com jsdom; integração com o `.wasm`; teste da CSP | dev-frontend, ci-cd |
| 8 | **Tela "Avisar o cliente":** itens, contato, canal, prévia editável, "ver o que a IA recebeu", envio e acompanhamento | Componente e axe: IA, reserva, editado, WhatsApp caído, contato que não recebe | dev-frontend |
| 9 | **e2e e revisão de segurança e LGPD:** sonda de CPF, contato, texto e descrição em todas as tabelas e logs; matriz de papéis | Fluxo completo da nota ao aviso; sonda; `leitura` | qa-e2e, seguranca-lgpd |
| 10 | **Consultas do piloto** (guardadas fora do repositório público): avisos por origem do texto (IA e reserva), taxa de aviso editado, maior aviso (itens e notas citadas), avisos por cliente (o maior), motivos de reserva | Rodam contra o banco de teste e devolvem só contagens | banco-supabase |

Paralelo: 0, 1, 2 e 3 (tabelas) correm juntos; 4 depende de 0, 2 e 3; 5 depende de 3; 6 depende de 0 (fixtures) e ganha dados reais com a 004; 7 depende de 1; 8 depende de 0 e 4; 9 e 10 fecham. As fatias verticais entregáveis, cada uma revisável sozinha, são: (a) contrato, (b) domínio do aviso, (c) banco, (d) API, (e) worker, (f) tela da nota, (g) DANFSe, (h) tela do aviso.

### Dependências

- **004:** o contrato congelado (`v1-analise.ts` e `tipos.ts`), em especial `GET /notas/{id}/analise`, `AnaliseDaNota`, `ItemComparado`, `Pendencia`, `Causa`, o catálogo e as ações da pendência. Sem o contrato na `main`, a 006 trabalha só com fixtures.
- **016:** o `Mensageiro` (pelo worker), `escolherCanal`, `GET /whatsapp` e o histórico de mensagens (a situação do aviso vem da `mensagem`).
- **017:** `redigirComGuardas`, as guardas, a reserva e o preenchimento, sem mudança.
- **003:** `GET /notas/{id}/xml` com trilha, a nota lida e a retenção do XML (`xml_apagado_em`).
- **001 e 008:** papéis, RLS, `definirRota`, `exigeContaAtiva`, clientes, contatos e a situação da conta; a CSP.
- **Libera:** o piloto com 004, 005, 006 e 007. A 005 linka para as páginas daqui; a 009 reusa o módulo do DANFSe.
