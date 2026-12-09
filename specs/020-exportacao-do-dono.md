# Spec — Conforma · Exportação de dados do escritório (só o dono)

- ID: 020
- Autor (agente): Criador
- Data: 03/12/2026
- Tier: T2 (dado do escritório e dos clientes dele, LGPD)
- Status: construída direto (modo mão na massa); portão é o CI local verde
- Branch: exportacao-do-dono   ·   Worktree: worktrees/conforma/exportacao
- Tamanho: M · depende de: 003, 004, 006, 007 (copia o desenho do relatório: rota, fila, worker, bucket), 008 (conta em só leitura)

## Objetivo

Cumprir o que os termos, a privacidade e o DPA já prometem: com o cancelamento, o dono pode levar os dados do escritório antes do apagamento (90 dias depois do fim do período pago). A tela do plano já diz "exportação liberada"; hoje não existe exportação.

O dono pede, o worker monta um ZIP com planilhas CSV e o dono baixa por uma URL assinada. Só o dono. Sem CPF. Sem XML.

## Decisões do Alberto (03/12/2026)

1. Exportação só do dono: um ZIP com planilhas CSV, sem CPF.
2. A planilha na tela de pendências continua fora (spec 005, decisão 12). Esta spec não cria botão de planilha em nenhuma outra tela.

## Escopo (dentro)

- Três rotas em `/api/v1/exportacoes`, todas de `definirRota`, com Zod estrito.
- O pedido entra na fila `rotinas` (a mesma das rotinas do pg_cron), com `{"rotina": "gerar_exportacoes"}`. Nenhuma fila nova: a lista fechada de filas e o consumo da `fila.ts` ficam como estão.
- Worker que lê com `service_role`, sempre filtrando por `escritorio_id`, e escreve o ZIP em streaming.
- Tabela `exportacao`, bucket privado `exportacoes`, rotina de expiração (nasce desligada).
- Seção "Exportar dados do escritório" em Configurações, só para o dono; link na tela do plano quando a conta está em só leitura ou cancelada.

## Fora do escopo

- XML das notas, CPF, nome ou endereço de destinatário pessoa física, texto de mensagem ao cliente, recado e retrato do relatório, contatos (e-mail, telefone), dados de cobrança.
- Exportação para analista e leitura; exportação agendada; envio do ZIP por e-mail ou WhatsApp.
- Planilha na tela de pendências ou em qualquer outra tela (spec 005, decisão 12).
- Importação do ZIP em outro sistema.
- Prazo das cópias de segurança (continua `[[PREENCHER]]` no DPA, com o Alberto).

## Contrato da API (`apps/web/shared/contratos/v1-exportacao.ts`)

Todas as rotas exigem o papel `dono` (analista e leitura recebem 403). Nenhuma passa por `exigeContaAtiva`: valem com a conta em teste, ativa, atrasada, suspensa ou cancelada dentro do prazo de apagamento.

| Rota | Corpo | Resposta |
|---|---|---|
| `POST /api/v1/exportacoes` | `{}` (objeto vazio estrito) | 202 `Exportacao` (pedido novo); 200 com o pedido em andamento, se já existir um `na_fila` ou `gerando` |
| `GET /api/v1/exportacoes` | sem consulta | 200 lista das 10 últimas, mais novas primeiro |
| `GET /api/v1/exportacoes/{id}/arquivo` | `id` UUID | 200 `{ url, expiraEm, nomeDoArquivo }`; a URL vale 5 minutos |

`Exportacao`: `{ id, situacao, tamanhoBytes, criadoEm, prontaEm, venceEm, motivoFalha }`.

- `situacao`: `na_fila`, `gerando`, `pronta`, `falhou` ou `expirada`. Uma `pronta` com `venceEm` no passado já aparece como `expirada` mesmo antes de a rotina rodar.
- Limite novo `exportacao_criar`: 3 por dia por escritório (chave `escritorio`, janela de 1 dia). Passou, 429 com `Retry-After`.
- Arquivo de exportação `expirada`, `falhou` ou ainda em geração: 422 `REGRA_DE_NEGOCIO` com `SITUACAO_INVALIDA`. Id de outro escritório: 404.
- Cada pedido e cada download deixam uma linha na trilha (`exportacao.pedida`, `exportacao.baixada`), sem texto nem valor. O worker deixa `exportacao.gerada` e `exportacao.falhou`.

## Banco (migração `20261203300000_exportacao.sql`)

- `public.exportacao`: `id`, `escritorio_id`, `pedido_por`, `situacao` (enum `situacao_exportacao`), `tamanho_bytes`, `erro` (código curto, nunca texto livre), `criado_em`, `iniciado_em`, `pronta_em`, `expira_em`, `atualizado_em`. O caminho do arquivo não é coluna: é sempre `<escritorio_id>/<id>.zip`.
- Um pedido em andamento por escritório (índice único parcial em `na_fila` e `gerando`).
- RLS: o dono do escritório lê as do próprio escritório; analista, leitura e outro escritório não leem. Nenhuma política de escrita; `revoke all` de `anon` e `authenticated` e `grant select` por coluna.
- Funções (`security definer`, `search_path` vazio, comentário `rpc:`):
  - para a sessão: `pedir_exportacao(p_escritorio)` (só dono; cria, enfileira na mesma transação e deixa trilha) e `caminho_da_exportacao(p_exportacao)` (só dono; só `pronta` e dentro do prazo; deixa trilha antes de devolver o caminho);
  - para o `service_role`: `exportacoes_para_gerar`, `iniciar_exportacao`, `devolver_exportacao`, `concluir_exportacao` (grava `pronta_em` e `expira_em = agora + 7 dias`), `falhar_exportacao`, `limpar_exportacoes`, `marcar_exportacoes_expiradas` e `exportacoes_orfas`.
- Bucket privado `exportacoes`, só `application/zip`, sem política para `authenticated` nem `anon`: a pessoa baixa por URL assinada; só o `service_role` lê e grava.
- Rotina `expirar-exportacoes` (pg_cron, `40 5 * * *`) enfileira `expirar_exportacoes` na fila `rotinas`. **Nasce desligada**, como as outras. O worker apaga o ZIP vencido do Storage e só depois marca `expirada`; e apaga arquivo sem linha.

## Worker (`apps/worker/src/exportacao/`)

- Rotina `gerar_exportacoes`, registrada em `rotinas` pelo módulo `exportacao`. A mensagem não carrega dado: a rotina pede ao banco os pedidos `na_fila` (e os `gerando` parados há mais de 10 minutos) e gera um de cada vez. A geração é pesada e o plano é de 3 por dia, então não há concorrência.
- `iniciar_exportacao` é a trava: dois consumidores ou uma mensagem repetida nunca geram o mesmo pedido duas vezes.
- Páginas de 1.000 linhas por tabela, por cursor de `id`, sempre com `eq("escritorio_id", ...)`. Cada arquivo do ZIP é escrito conforme as páginas chegam; nada de carregar o escritório inteiro.
- ZIP com `yazl` (o par do `yauzl`, que o worker já usa para ler), gravado no Storage como fluxo.
- Falha passageira do banco ou do Storage devolve o pedido para `na_fila` e repete a mensagem (`ErroTemporario`); falha definitiva marca `falhou` com um código (`erro_ao_montar`, `armazenamento`, `tempo_esgotado`).

## Conteúdo do ZIP

`leia-me.txt` (o que é cada arquivo e cada coluna, a data da exportação e a versão do formato), `clientes.csv`, `notas.csv`, `pendencias.csv` e `avisos.csv`.

| Arquivo | Colunas |
|---|---|
| `clientes.csv` | CNPJ, razão social, nome fantasia, regime, UF, município (IBGE), situação, cadastrado em |
| `notas.csv` | chave de acesso, modelo, número, série, emitida em, CNPJ do emitente, CNPJ do cliente, valor total, situação da nota, resultado da análise, simulada, pendências abertas, versão do motor, versão da base |
| `pendencias.csv` | chave da nota, CNPJ do cliente, causa, severidade, item, campo, impacto em reais, simulada, situação (aberta, resolvida, ignorada ou obsoleta), detectada em, baixada em |
| `avisos.csv` | CNPJ do cliente, canal, situação, criado em, enfileirado em (sem assunto e sem texto) |

Formato pensado para o Excel em português:

- UTF-8 com BOM, separador `;`, quebra de linha CRLF;
- número com vírgula decimal e sem separador de milhar (`1234,56`);
- data `dd/MM/yyyy`; com hora `dd/MM/yyyy HH:mm`, horário de Brasília;
- CNPJ com pontuação e chave de acesso em grupos de 4 dígitos separados por espaço, para o Excel não transformar em notação científica nem cortar zero à esquerda;
- campo com `;`, aspas ou quebra de linha vai entre aspas, com as aspas dobradas;
- **proteção contra fórmula:** célula de texto que começa com `=`, `+`, `-`, `@`, tab ou CR ganha um apóstrofo na frente. Número que o próprio sistema formata não passa por essa regra.

A regra pura (escrever CSV, escapar, mascarar, formatar e montar as linhas) mora em `packages/dominio/src/exportacao/`, exportada por subcaminho, com teste de unidade.

## LGPD

- **Base legal:** execução do contrato e obrigação de devolver os dados do controlador no fim da relação (o escritório é controlador, o Conforma é operador). O pedido é do dono.
- **Minimização:** sem CPF, sem nome ou endereço de destinatário pessoa física (esses campos nem existem no banco; a nota guarda só tipo, UF e município), sem XML, sem texto de aviso, sem contato do cliente.
- **Razão social de pessoa:** MEI e empresário individual têm o CPF no fim da razão social. Qualquer CPF (com ou sem pontuação, e não um pedaço de CNPJ) no nome ou no nome fantasia sai como `***.***.***-**`. O nome da pessoa continua, porque é do próprio escritório e ele já o tem; a regra de `nomeDoClienteEhDePessoa` (spec 007) é a referência, e a máscara vale para qualquer cliente, não só para os que ela marca.
- **Retenção:** o ZIP fica 7 dias e a linha de controle (sem dado pessoal) fica até o fim do escritório. Arquivo sem linha é apagado pela rotina.
- **Acesso:** bucket sem política para a pessoa; URL assinada de 5 minutos, gerada só depois da trilha; a URL nunca vai para o log. O worker nunca grava o conteúdo do ZIP em log, só ids, contagens e códigos.
- **Isolamento:** toda consulta do worker filtra por `escritorio_id` do pedido; o teste do worker prova que um escritório não vê dado de outro.

## Tela

- Seção "Exportar dados do escritório" na aba Escritório de Configurações, só para o dono (analista e leitura não veem a seção): texto curto do que vai e do que não vai, botão "Pedir exportação", lista das últimas exportações com a situação e o botão "Baixar" nas prontas.
- Enquanto há pedido `na_fila` ou `gerando`, a lista pergunta de novo a cada 3 segundos.
- A tela do plano, com a conta suspensa ou cancelada, ganha um link "Exportar os dados do escritório" para a seção (`/configuracoes/escritorio#exportar-dados`).
- O manual do assistente descreve a seção na tela de Configurações.
- O DPA troca o `[[PREENCHER: formato da exportação e prazo das cópias de segurança | Alberto]]` pelo formato (ZIP com planilhas CSV, disponível por 7 dias); fica um `[[PREENCHER]]` só para o prazo das cópias de segurança.

## Testes

- Unidade no domínio: escape de fórmula, aspas, máscara de CPF, número e data.
- pgTAP: RLS (dono lê as suas, analista não lê, outro escritório não vê), escrita negada a `authenticated`, bucket e ausência de política, função que só o dono executa, rotina desligada.
- Worker, com repositório falso: o ZIP tem os 5 arquivos; sonda de LGPD (CPF de razão social de MEI e dado de destinatário pessoa física não aparecem em nenhum arquivo); um escritório não vê dado de outro.
- Rotas: dono 202 ou 200, analista 403, leitura 403, limite de 3 por dia, conta suspensa e cancelada ainda exportam.
- Tela: teste de componente.
- `e2e/exportacao.spec.ts`: o dono pede, espera ficar pronta, baixa o ZIP, confere os nomes dos arquivos e o cabeçalho do `notas.csv`; o analista não vê a seção.

## Riscos

| Risco | Resposta |
|---|---|
| Escritório grande estoura a memória | Páginas de 1.000 e ZIP em fluxo; o teste do worker confere o número de leituras e que nenhuma página pede mais de 1.000 linhas |
| Injeção de fórmula na planilha | Apóstrofo em célula de texto que começa com `=`, `+`, `-`, `@`, tab ou CR |
| Vazamento entre escritórios | Filtro por `escritorio_id` em toda consulta, caminho `<escritorio_id>/<id>.zip` e teste do worker |
| URL assinada vazada | 5 minutos, sempre depois da trilha, fora do log, ZIP sem CPF e sem XML |
| Arquivo esquecido no Storage | Rotina de expiração e de arquivo órfão (nasce desligada; entra na lista de rotinas a ligar do deploy) |
| Streaming do Storage não validado em produção | A gravação usa o corpo em fluxo do `supabase-js` (`duplex: "half"`); fica para o Alberto conferir no ambiente de teste na primeira exportação real |
