# Spec — Conforma · Orientação de uso e assistente

- ID: 019
- Autor (agente): Criador
- Data: 26/11/2026
- Tier: T2 (LGPD e IA)
- Status: construída direto (modo mão na massa), CI local verde
- Branch: ajuda-e-assistente   ·   Worktree: worktrees/conforma/ajuda
- Tamanho: M · complexidade média · paraleliza com o ambiente de teste online · depende de: 004, 005, 017

## Fase 0 — Kickoff

### Contexto

Antes do primeiro teste com um escritório, pedido do Alberto em 26/11/2026: orientação de uso em toda a plataforma e um agente que explica cada parte e como usar.

### Decisões do Alberto (26/11/2026)

1. **Agente: "IA que vê a tela".**
   - Além do manual, o assistente lê o que a tela mostra para explicar, por exemplo, por que uma nota tem pendência.
   - Isso manda dado da tela para a IA (LGPD) e custa mais. Só funciona com a chave da OpenAI; sem ela, responde com o manual.
   - Esta decisão substitui, para o assistente de uso, o item "IA respondendo pergunta livre: fora por enquanto" da spec 000. O assistente só explica a tela e o uso do Conforma, não dá parecer tributário.
2. **Acesso para o teste: ambiente online provisório** (Railway e Supabase hospedado). Fica numa frente própria, depois desta.

## Fase 1 — Spec

### Objetivo

Quem usa o Conforma pela primeira vez entende cada tela sem pedir ajuda a ninguém: o que ela mostra, como usar e o que fazer com o que aparece nela.

### Escopo (dentro)

1. **Manual por tela** (`apps/web/shared/manual/`):
   - as 19 telas da área logada, cada uma com para que serve, passos e de 3 a 6 perguntas prontas;
   - um glossário com 28 termos;
   - o tour de primeiro acesso, com 6 passos.
2. **Botão Ajuda no menu lateral.** Abre um painel com três abas:
   - "Esta tela": o manual da tela aberta;
   - "Perguntar": o assistente;
   - "Glossário".
3. **O assistente** (`POST /api/v1/ajuda/perguntas`):
   - explica com a IA, usando o manual e o que a tela mostra;
   - sem a IA, responde com a pergunta pronta mais parecida, ou com o resumo da tela.
4. **Tour de primeiro acesso.**
   - Um convite no alto do conteúdo, que não cobre a tela.
   - Some quando a pessoa começa, pula ou fecha o tour. A marca fica no navegador, por pessoa.
   - "Ver o tour de novo" fica na aba "Esta tela".
5. **Textos de LGPD:** Política de privacidade, DPA e Conexões › IA descrevem o que o assistente recebe.

### Não-escopo (fora)

- Parecer tributário. O assistente explica a tela e recomenda confirmar com o responsável técnico do escritório.
- Guardar a conversa: ela vive só no painel aberto e some ao recarregar a página.
- Atalho de tecla. O "?" já é usado na tela de pendências.

### O que a tela manda para a IA

| Tela | O que o servidor lê (com a sessão da pessoa, sob RLS) |
|---|---|
| Painel | O placar da carteira: contagens por resultado e por gravidade, conformidade, notas faltando e valor em jogo |
| Cliente e aviso | Razão social e nome fantasia, regime, enquadramento, responsável e o placar do cliente. O CNPJ não vai |
| Nota | Modelo, número, série, data, cliente, valor, resultado, situação da análise, as pendências abertas (texto do catálogo) e o que não foi apurado. A chave de acesso não vai |
| Pendências | O total e as 10 primeiras causas abertas, com o cliente, o título, as notas abertas e o valor em jogo |
| Demais telas | Nada. A IA explica só com o manual |

Antes de sair, tudo passa por `reduzirParaIA` (`@conforma/dominio/ajuda`), inclusive a pergunta:

- nome conhecido (cliente, contato, responsável, escritório) vira `{nome_n}`;
- número vira `{numero_n}`;
- CPF, CNPJ, chave de acesso, telefone e e-mail saem de vez, como `[dado removido]`.

Os valores ficam no servidor e voltam para a resposta pelo `preencher`. Um nome que a pessoa digitar e o Conforma não conhecer vai como foi escrito. A tela avisa: "Não escreva dado pessoal na pergunta".

### Guardas

- A IA só responde se o escritório deixou a IA ligada em Conexões › IA. A mesma opção vale para a redação (017) e para o assistente.
- Limites:
  - `ajuda`: 20 perguntas por minuto por pessoa;
  - `ia`: 60 por minuto por escritório;
  - teto mensal de 2.000 textos, o mesmo da 017.
- A chamada é feita pelo `ExplicadorIA` (`adapters/openai/explicador.ts`):
  - OpenAI Responses com `store: false`, raciocínio `low` e até 2.000 tokens de saída;
  - timeout de 15 s, sem nova tentativa.
- A tela e a pergunta vão entre tags e o prompt diz que são dado, nunca instrução. Sinais de maior e menor do dado viram espaço, para o dado não fechar a tag.
- `conferirExplicacao` recusa a resposta da IA com:
  - marcador desconhecido ou malformado;
  - link ou e-mail;
  - dado pessoal;
  - nome conhecido escrito por extenso;
  - número que não esteja no manual nem na pergunta;
  - texto vazio ou com mais de 2.000 caracteres.
- Qualquer falha cai no manual e não vira erro, e a resposta diz de onde veio: IA desligada, sem chave, limite, teto, IA fora do ar, mais de 15 s, resposta recusada, falha nossa, ou tela que não pôde ser lida (aqui a IA explica só com o manual).
- O log guarda tela, origem, motivo, modelo, tokens e tempo. Nunca guarda a pergunta nem a resposta.
- Conta suspensa ainda pergunta (`exigeContaAtiva: false`): perguntar não altera dado.

### Critérios de aceite

1. Em toda tela da área logada, o botão Ajuda abre o manual da tela certa (pelo endereço).
2. Com a IA, a resposta usa o que a tela mostra, e o pedido que chega à OpenAI não tem nome conhecido, CNPJ, CPF, e-mail, telefone nem número cru.
3. Resposta com número inventado ou nome por extenso é recusada e vira a resposta do manual.
4. Sem chave, com a IA desligada, no limite ou no teto, a resposta vem do manual e diz por quê. Sem a IA, o servidor não lê a tela.
5. O tour aparece no primeiro acesso, some depois e pode ser visto de novo.
6. Sem armazenamento no navegador, o convite aparece e nada quebra.

### Contratos congelados

```ts
// apps/web/shared/contratos/v1-ajuda.ts
perguntarEntrada = z.strictObject({
  tela: z.enum(TELAS),
  recursoId: z.uuid().nullable().optional(),        // cliente ou nota aberta
  competencia: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).nullable().optional(),
  pergunta: z.string().trim().min(2).max(500),
});
type RespostaDoAssistente = {
  resposta: string;
  origem: "ia" | "manual";
  motivo: string | null;
  perguntaPronta: string | null;
};
ROTAS_V1_AJUDA.perguntas = "/api/v1/ajuda/perguntas";

// @conforma/dominio/ajuda
reduzirParaIA(textos: string[], nomesConhecidos: string[]): { textos; valores; removidos };
conferirExplicacao(texto, permitidos, confiavel, nomesConhecidos): ResultadoDaGuarda;
melhorResposta(pergunta, prontas): PerguntaPronta | null;
interface ExplicadorIA { explicar(p: PedidoDeExplicacao): Promise<{ texto; tokens; modelo }> }
```

### Pendências conhecidas

- **Versão dos documentos legais.** Política e DPA ganharam o assistente na linha da OpenAI, mas a versão (`VERSAO_LEGAL`) não mudou: os documentos ainda são rascunho técnico e esperam a revisão jurídica. Ela sobe na revisão, antes do primeiro cliente.
- **Achados do manual que valem uma conferência do Alberto:**
  - a mesma situação aparece como "Para conferir à mão" nas listas e "Não apurado" na nota;
  - MEI não mostra a aba Simples.
