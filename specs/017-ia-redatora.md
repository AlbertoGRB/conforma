# Spec — Conforma · IA redatora

- ID: 017
- Autor (agente): Criador
- Data: 24/11/2026
- Tier: T2 (LGPD e IA)
- Status: proposta, aguarda o Portão 1
- Branch: feat-ia-redatora   ·   Worktree: worktrees/conforma/feat-ia-redatora
- Tamanho: M · complexidade média · paraleliza com 003, 008 e 016 · depende de: 001

## Fase 0 — Kickoff

### Contexto

A regra é "a IA escreve, o motor calcula" (princípio 5 da spec 000). A IA redige:

- o aviso ao cliente (006);
- o resumo da manhã (013);
- o pedido de notas (003).

Ela nunca vê dado pessoal e nunca escreve número. Recebe marcadores (`{cliente}`, `{valor_1}`) e o Conforma preenche os valores depois. Se o texto vier com número, nome ou marcador inventado, ele é recusado e entra o texto fixo de reserva. O contador vê e pode editar tudo antes de enviar.

A 017 entrega a porta `RedatorIA`, as duas guardas (entrada e saída), os textos de reserva, o preenchimento dos marcadores, o controle de uso e a configuração por escritório. Quem monta o pedido a partir das pendências é a 006 e a 013.

### Perguntas e respostas

1. **Qual modelo?**
   - OpenAI, pela API de Responses, com modelo em variável de ambiente (`IA_MODELO`, padrão `gpt-5.4-mini`). Decisão do Alberto em 24/11/2026, no lugar do fornecedor previsto antes: a conta da OpenAI já tem contrato de retenção de dados e não usa os dados para treinar modelos.
   - `store: false` em toda chamada e esforço de raciocínio `low`; o teto de saída (2.000 tokens) tem folga para o raciocínio.
2. **Como a IA não inventa número?**
   - A guarda de saída recusa qualquer dígito e qualquer número por extenso ("dois", "doze", "mil", "reais"). "Um" e "uma" ficam fora da lista, porque são artigos.
   - Todo número vira marcador: valor, contagem, número da nota, NCM, data.
3. **Como a IA não vê dado pessoal?**
   - O pedido leva só dado derivado: código e título da pendência, orientação, campo, NCM e NBS como marcador, descrição do produto e o tom.
   - Nomes de cliente, contato, responsável e escritório viram marcadores antes da chamada.
   - Uma guarda de entrada varre o corpo serializado procurando CPF, CNPJ, e-mail, telefone e os nomes conhecidos daquele escritório. Se achar, a chamada não sai e entra o texto de reserva.
4. **E se a IA cair ou demorar?**
   - Timeout de 15 s, sem nova tentativa: entra o texto de reserva.
   - A tela nunca espera mais que isso.
5. **Custo:**
   - Teto de 2.000 textos por escritório por mês. Acima disso, texto de reserva.
   - O uso fica registrado por mês, com chamadas e tokens.
6. **O escritório pode desligar?** Sim, em Conexões › IA. Desligada, todo texto é o de reserva.

### Riscos

| Risco | Efeito | Resposta |
|---|---|---|
| Texto com número errado chega ao cliente | Orientação errada, responsabilidade | Nenhum dígito nem número por extenso passa; os valores vêm só do banco; o contador revê antes de enviar |
| Dado pessoal vai para a IA | Infração da LGPD, transferência internacional sem base | Marcadores antes da chamada; guarda de entrada sobre o corpo serializado; teste automático sobre o corpo enviado |
| A IA escreve coisa fora do assunto ou instrução vinda do texto do produto | Texto estranho ao cliente | Descrição de produto vai como dado delimitado; guarda de tamanho; marcadores obrigatórios precisam aparecer; o contador revê |
| Conta da IA cara | Margem | Teto por escritório, cache do prompt e opção de modelo menor |

### Segurança e LGPD

- **A IA nunca recebe:** XML, CPF, CNPJ, telefone, e-mail nem os nomes que o Conforma conhece (contatos, clientes, escritório).
- **Descrição do produto ou do serviço:** vai para a IA, por decisão do Alberto em 24/11/2026. É texto livre e pode citar uma pessoa, inclusive paciente numa NFS-e; o DPA e a Política de privacidade dizem isso.
- **Papéis:** a OpenAI é suboperadora no DPA, sob o contrato de retenção de dados da conta e sem uso dos dados para treino. A transferência internacional segue as cláusulas-padrão da ANPD (Res. 19/2024).
- **Segredo:** a chave fica só em variável de ambiente (`OPENAI_API_KEY`), no servidor e no worker.
- **Log:** guarda tipo, modelo, tokens, tempo e motivo de recusa. Nunca o pedido nem o texto.

## Fase 1 — Spec  ⏳ [PORTÃO 1: Alberto aprova]

### Objetivo

Que todo texto ao cliente e à equipe saia bem escrito e no tom do escritório, sem nenhum número que não venha do motor ou do banco e sem nenhum dado pessoal enviado à IA.

### Escopo (dentro)

1. **A porta `RedatorIA`** com três adaptadores:
   - OpenAI;
   - texto fixo de reserva;
   - falso para teste.
2. **As guardas:**
   - de entrada: marcadores e varredura de dado pessoal;
   - de saída: dígito, número por extenso, marcador desconhecido, marcador obrigatório ausente e tamanho.
3. **O preenchimento:** marcador vira valor no formato pt-BR (`R$ 1.234,56`, `dd/MM/yyyy`, contagem por extenso só quando o Conforma escreve).
4. **Textos de reserva** para os três tipos, nos tons formal e próximo.
5. **Conexões › IA:**
   - ligar e desligar;
   - tom;
   - o que a IA recebe e o que nunca recebe;
   - uso do mês.
6. **O uso por escritório** com teto mensal.

### Não-escopo (fora)

- Montar o pedido a partir das pendências: fica com a 006 (aviso) e a 013 (resumo).
- Sugestão de cClassTrib (015).
- IA respondendo pergunta livre (spec 000).

### Segurança da parte

| Parte | Por onde | Proteções |
|---|---|---|
| Telas | `GET` e `PATCH /api/v1/ia`, `GET /api/v1/ia/uso` | alterar: só `dono`; limite `escrita` |
| Redação | chamada de servidor por `RedatorIA`, nunca do navegador | guardas de entrada e saída; limite `ia` (60 por minuto por escritório); teto mensal |
| OpenAI (saída) | `adapters/openai/` | timeout de 15 s, sem nova tentativa; `store: false`; `max_output_tokens` de 2.000; chave só no servidor e no worker |

### Critérios de aceite

1. Um texto da IA com "R$ 12,50", "3 notas", "nota 18.201", "doze reais" ou "dois ajustes" é recusado, e o resultado é o texto de reserva.
2. Um pedido com CPF, CNPJ, e-mail, telefone ou o nome de um contato do escritório não sai. O teste confere o corpo que chegaria à API.
3. Marcador desconhecido (`{valor_9}` sem estar no pedido) ou marcador obrigatório ausente (`{cliente}`) é recusado.
4. Com a IA desligada, sem chave, fora do ar, acima de 15 s ou acima do teto, o texto é o de reserva, e a tela mostra "texto padrão".
5. O texto final tem os valores preenchidos no formato pt-BR, e o resultado diz se veio da IA ou da reserva.
6. O uso do mês conta chamadas e tokens por escritório.
7. Isolamento: RLS nas tabelas novas.

### Contratos congelados

**Domínio** (`@conforma/dominio/redacao`, puro)

```ts
type TipoTexto = "aviso_cliente" | "resumo_manha" | "pedido_notas";
type Tom = "formal" | "proximo";
type Marcador = `{${string}}`;
type ValorMarcador =
  | { tipo: "nome"; valor: string }                 // cliente, contato, responsável, escritório
  | { tipo: "dinheiro"; valor: string }             // Decimal em string
  | { tipo: "contagem"; valor: number }
  | { tipo: "codigo"; valor: string }               // NCM, NBS, número da nota, cClassTrib
  | { tipo: "data"; valor: string };                // ISO
type FatoParaIA = {                                 // o que a IA pode ver
  codigo: string;                                   // catálogo de pendências da 004
  titulo: string;
  orientacao: string;
  campos: string[];
  marcadores: Marcador[];                           // números e nomes deste fato
  descricaoProduto: string | null;                  // dado, nunca instrução
};
type PedidoDeTexto = {
  tipo: TipoTexto;
  tom: Tom;
  obrigatorios: Marcador[];                         // ex.: {cliente}, {escritorio}
  fatos: FatoParaIA[];
};
type TextoRedigido = { texto: string; origem: "ia" | "reserva"; motivo: string | null; modelo: string | null };

conferirEntrada(p: PedidoDeTexto, proibidos: string[]): { ok: true } | { ok: false; motivo: string }
conferirSaida(texto: string, permitidos: Marcador[], obrigatorios: Marcador[]): { ok: true } | { ok: false; motivo: string }
preencher(texto: string, valores: Record<Marcador, ValorMarcador>): string
textoDeReserva(p: PedidoDeTexto): string
```

**Porta**

```ts
interface RedatorIA { redigir(p: PedidoDeTexto): Promise<{ texto: string; tokens: { entrada: number; saida: number }; modelo: string }> }
// No servidor: redigirComGuardas(p, valores, escritorioId) → TextoRedigido. Ela aplica a config, o teto,
// as duas guardas, o timeout, a reserva e o preenchimento, e registra o uso.
```

**Banco**

```sql
config_ia (escritorio_id uuid pk fk, ligada bool default true, tom text default 'proximo' check (tom in ('formal', 'proximo')),
           atualizada_em timestamptz)
uso_ia    (escritorio_id uuid fk, mes date, chamadas int default 0, reservas int default 0,
           tokens_entrada bigint default 0, tokens_saida bigint default 0, primary key (escritorio_id, mes))
```

- `privado.registrar_uso_ia(escritorio, chamadas, reservas, tokens_entrada, tokens_saida)` faz upsert atômico.

**API** (contrato em `apps/web/shared/contratos/v1-ia.ts`)

```
GET    /api/v1/ia        → { ligada, tom, modelo, teto, usadoNoMes }
PATCH  /api/v1/ia        → 200                      (dono; corpo { ligada?, tom? })
GET    /api/v1/ia/uso    → { meses: { mes, chamadas, reservas }[] }
```

### Testes esperados

- **Guarda de saída:** a lista do critério 1, mais casos que passam ("um ajuste resolve", "confira o primeiro item", marcadores certos).
- **Guarda de entrada:** CPF e CNPJ com e sem máscara, e-mail, telefone com e sem +55, nome de contato no meio da descrição do produto.
- **`preencher`:** dinheiro, contagem, data e código.
- **Reserva:** os três tipos nos dois tons, com os obrigatórios presentes.
- **`redigirComGuardas`** com o adaptador falso: IA desligada, teto, timeout, texto recusado e uso registrado.
- **Corpo enviado:** o teste captura o corpo que iria para a OpenAI e prova que não tem nenhum dado proibido.
- **Contrato do adaptador OpenAI:** resposta gravada, inclusive resposta cortada e barrada pelo filtro.
- **pgTAP:** isolamento e upsert do uso.

### Fronteira de arquivos

- `packages/dominio/src/redacao/**`
- `apps/web/adapters/openai/**`, `apps/web/server/redacao.ts`, `apps/web/app/api/v1/ia/**` e `apps/web/shared/contratos/v1-ia.ts`
- a parte da IA em `apps/web/features/conexoes/**`
- `supabase/migrations/*_ia.sql` e `supabase/tests/ia_*.sql`
- dependência `openai` em `apps/web/package.json`

### Decisões para o Alberto

1. Chave da API da OpenAI para o Conforma, separada das outras.
2. Modelo padrão: `gpt-5.4-mini`, o mesmo do outro produto do Alberto; troca pela `IA_MODELO`, desde que seja modelo de raciocínio.
3. Teto de 2.000 textos por escritório por mês.

## Fase 3 — Plano + TDD  ⏳ [PORTÃO 2: Alberto aprova]

| # | Passo | Teste vermelho primeiro | Quem |
|---|---|---|---|
| 1 | Domínio da redação: guardas, preenchimento, reserva | listas do critério 1 e 2 | dev-backend |
| 2 | Banco: `config_ia`, `uso_ia`, RLS | pgTAP | banco-supabase |
| 3 | Adaptador OpenAI e `redigirComGuardas` | corpo enviado, timeout, teto, reserva | dev-backend |
| 4 | Rotas e tela Conexões › IA | contrato e axe | dev-backend e dev-frontend |
