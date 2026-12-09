import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { definirRota } from "./definir-rota";
import { usarDependencias } from "./dependencias";
import { ErroDeBanco, ErroDeRota } from "./erros";
import { ipReal } from "./ip-real";
import { criado, lista, ok, semConteudo } from "./respostas";
import { comParametros, criarFalsas, ORIGEM, requisicao, type Falsas } from "./testes/falsas";

const EMAIL_SONDA = "sonda.pessoa@exemplo.test";
const CPF_SONDA = "123.456.789-09";

let falsas: Falsas;
beforeEach(() => {
  falsas = criarFalsas();
  usarDependencias(falsas);
});
afterEach(() => usarDependencias(null));

const corpoDeExemplo = z.strictObject({ nome: z.string().min(1) });
const nada = comParametros({});

async function json(resposta: Response) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (await resposta.json()) as Record<string, any>;
}

describe("definirRota: recusas", () => {
  const GET = definirRota({ limite: "leitura" }, async () => ok({ ola: "mundo" }));
  const POST = definirRota({ limite: "escrita", corpo: corpoDeExemplo }, async ({ corpo }) =>
    criado({ nome: corpo.nome }),
  );
  const POST_DONO = definirRota({ limite: "escrita", papeis: ["dono"] }, async () => semConteudo());

  it("401 SEM_SESSAO sem sessão, no envelope e com o id da requisição", async () => {
    const resposta = await GET(requisicao("/api/v1/x"), nada);
    expect(resposta.status).toBe(401);
    const corpo = await json(resposta);
    expect(corpo.erro.codigo).toBe("SEM_SESSAO");
    expect(corpo.erro.idRequisicao).toBe(resposta.headers.get("x-request-id"));
    expect(resposta.headers.get("cache-control")).toBe("no-store");
  });

  it("403 SEM_PERMISSAO quando o papel não basta", async () => {
    falsas.entrarComo("analista");
    expect((await POST_DONO(requisicao("/api/v1/x", { metodo: "POST" }), nada)).status).toBe(403);
    falsas.entrarComo("leitura");
    const resposta = await POST_DONO(requisicao("/api/v1/x", { metodo: "POST" }), nada);
    expect(resposta.status).toBe(403);
    expect((await json(resposta)).erro.codigo).toBe("SEM_PERMISSAO");
  });

  it("deixa o dono passar", async () => {
    falsas.entrarComo("dono");
    expect((await POST_DONO(requisicao("/api/v1/x", { metodo: "POST" }), nada)).status).toBe(204);
  });

  it("403 quando a pessoa não tem escritório e a rota exige um", async () => {
    falsas.estado.usuario = { id: "u", email: "u@exemplo.test", nome: "U" };
    const resposta = await GET(requisicao("/api/v1/x"), nada);
    expect(resposta.status).toBe(403);
  });

  it("403 com Origin de outro site, mesmo para quem tem sessão", async () => {
    falsas.entrarComo("dono");
    const resposta = await POST(
      requisicao("/api/v1/x", {
        metodo: "POST",
        corpo: { nome: "a" },
        cabecalhos: { origin: "https://site-malvado.test" },
      }),
      nada,
    );
    expect(resposta.status).toBe(403);
    expect((await json(resposta)).erro.codigo).toBe("SEM_PERMISSAO");
  });

  it("403 numa escrita sem Origin, e leitura sem Origin passa", async () => {
    falsas.entrarComo("dono");
    const semOrigem = new Request(`${ORIGEM}/api/v1/x`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nome: "a" }),
    });
    expect((await POST(semOrigem, nada)).status).toBe(403);
    expect((await GET(requisicao("/api/v1/x"), nada)).status).toBe(200);
  });

  it("confere o Origin antes da sessão", async () => {
    const resposta = await POST(
      requisicao("/api/v1/x", {
        metodo: "POST",
        corpo: { nome: "a" },
        cabecalhos: { origin: "https://site-malvado.test" },
      }),
      nada,
    );
    expect(resposta.status).toBe(403);
  });

  it("413 CORPO_GRANDE antes de olhar a sessão", async () => {
    const resposta = await POST(
      requisicao("/api/v1/x", {
        metodo: "POST",
        corpo: { nome: "a" },
        cabecalhos: { "content-length": String(1024 * 1024 + 1) },
      }),
      nada,
    );
    expect(resposta.status).toBe(413);
    expect((await json(resposta)).erro.codigo).toBe("CORPO_GRANDE");
  });

  it("413 também quando o corpo passa do limite sem avisar o tamanho", async () => {
    falsas.entrarComo("dono");
    const grande = "x".repeat(2000);
    const POST_PEQUENO = definirRota(
      { limite: "escrita", corpo: corpoDeExemplo, tamanhoMaximo: 1000 },
      async () => semConteudo(),
    );
    const resposta = await POST_PEQUENO(
      new Request(`${ORIGEM}/api/v1/x`, {
        method: "POST",
        headers: { origin: ORIGEM, "content-type": "application/json" },
        body: new ReadableStream({
          start(c) {
            c.enqueue(new TextEncoder().encode(JSON.stringify({ nome: grande })));
            c.close();
          },
        }),
        duplex: "half",
      } as RequestInit),
      nada,
    );
    expect(resposta.status).toBe(413);
  });

  it("429 LIMITE com Retry-After e os cabeçalhos RateLimit na 61ª escrita", async () => {
    falsas.entrarComo("dono");
    for (let i = 0; i < 60; i++) {
      const ok = await POST(
        requisicao("/api/v1/x", { metodo: "POST", corpo: { nome: "a" } }),
        nada,
      );
      expect(ok.status).toBe(201);
    }
    const resposta = await POST(
      requisicao("/api/v1/x", { metodo: "POST", corpo: { nome: "a" } }),
      nada,
    );
    expect(resposta.status).toBe(429);
    expect((await json(resposta)).erro.codigo).toBe("LIMITE");
    expect(Number(resposta.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(resposta.headers.get("ratelimit-limit")).toBe("60");
    expect(resposta.headers.get("ratelimit-remaining")).toBe("0");
    expect(resposta.headers.get("ratelimit-reset")).not.toBeNull();
  });

  it("aplica o limite antes do Zod: corpo inválido já limitado dá 429, não 400", async () => {
    falsas.entrarComo("dono");
    for (let i = 0; i < 60; i++) {
      await POST(requisicao("/api/v1/x", { metodo: "POST", corpo: { nome: "a" } }), nada);
    }
    const resposta = await POST(
      requisicao("/api/v1/x", { metodo: "POST", corpo: { lixo: 1 } }),
      nada,
    );
    expect(resposta.status).toBe(429);
  });

  it("400 VALIDACAO para campo desconhecido, com detalhes por campo", async () => {
    falsas.entrarComo("dono");
    const resposta = await POST(
      requisicao("/api/v1/x", { metodo: "POST", corpo: { nome: "a", intruso: true } }),
      nada,
    );
    expect(resposta.status).toBe(400);
    const corpo = await json(resposta);
    expect(corpo.erro.codigo).toBe("VALIDACAO");
    expect(corpo.erro.detalhes).toEqual([{ campo: "intruso", codigo: "unrecognized_keys" }]);
  });

  it("400 VALIDACAO para campo com tipo errado e para JSON quebrado", async () => {
    falsas.entrarComo("dono");
    const tipoErrado = await POST(
      requisicao("/api/v1/x", { metodo: "POST", corpo: { nome: 5 } }),
      nada,
    );
    expect(tipoErrado.status).toBe(400);
    expect((await json(tipoErrado)).erro.detalhes[0].campo).toBe("nome");

    const quebrado = await POST(
      new Request(`${ORIGEM}/api/v1/x`, {
        method: "POST",
        headers: { origin: ORIGEM, "content-type": "application/json" },
        body: "{nao e json",
      }),
      nada,
    );
    expect(quebrado.status).toBe(400);
  });

  it("400 para consulta e parâmetro de caminho fora do contrato", async () => {
    falsas.entrarComo("dono");
    const ROTA = definirRota(
      {
        limite: "leitura",
        consulta: z.strictObject({ pagina: z.coerce.number().int().min(1).default(1) }),
        parametros: z.strictObject({ id: z.uuid() }),
      },
      async ({ consulta, parametros }) => ok({ pagina: consulta.pagina, id: parametros.id }),
    );
    const id = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const resposta = await ROTA(requisicao("/api/v1/x?pagina=2"), comParametros({ id }));
    expect((await json(resposta)).dados).toEqual({ pagina: 2, id });
    expect((await ROTA(requisicao("/api/v1/x?outra=1"), comParametros({ id }))).status).toBe(400);
    expect((await ROTA(requisicao("/api/v1/x"), comParametros({ id: "nao-e-uuid" }))).status).toBe(
      400,
    );
  });
});

describe("definirRota: respostas", () => {
  it("responde { dados } e 201 em criação", async () => {
    falsas.entrarComo("dono");
    const POST = definirRota({ limite: "escrita" }, async () => criado({ id: "1" }));
    const resposta = await POST(requisicao("/api/v1/x", { metodo: "POST" }), nada);
    expect(resposta.status).toBe(201);
    expect(await json(resposta)).toEqual({ dados: { id: "1" } });
  });

  it("responde { dados, paginacao } em lista", async () => {
    falsas.entrarComo("leitura");
    const GET = definirRota({ limite: "leitura" }, async () =>
      lista([{ a: 1 }], { total: 1, pagina: 1, porPagina: 20, totalDePaginas: 1, temMais: false }),
    );
    const corpo = await json(await GET(requisicao("/api/v1/x"), nada));
    expect(corpo.dados).toEqual([{ a: 1 }]);
    expect(corpo.paginacao.total).toBe(1);
  });

  it("204 não leva corpo", async () => {
    falsas.entrarComo("dono");
    const DELETE = definirRota({ limite: "escrita" }, async () => semConteudo());
    const resposta = await DELETE(requisicao("/api/v1/x", { metodo: "DELETE" }), nada);
    expect(resposta.status).toBe(204);
    expect(await resposta.text()).toBe("");
  });

  it("erro de rota lançado pelo handler sai no envelope com o status do código", async () => {
    falsas.entrarComo("dono");
    const GET = definirRota({ limite: "leitura" }, async () => {
      throw new ErroDeRota("NAO_ENCONTRADO", "Não achei.");
    });
    const resposta = await GET(requisicao("/api/v1/x"), nada);
    expect(resposta.status).toBe(404);
    expect((await json(resposta)).erro.mensagem).toBe("Não achei.");
  });

  it("recusa do banco vira 409 DUPLICADO", async () => {
    falsas.entrarComo("dono");
    const POST = definirRota({ limite: "escrita" }, async () => {
      throw new ErroDeBanco("duplicado");
    });
    const resposta = await POST(requisicao("/api/v1/x", { metodo: "POST" }), nada);
    expect(resposta.status).toBe(409);
    expect((await json(resposta)).erro.codigo).toBe("DUPLICADO");
  });

  it("erro inesperado vira 500 ERRO_INTERNO sem stack e sem a mensagem original, com o idRequisicao", async () => {
    falsas.entrarComo("dono");
    const GET = definirRota({ limite: "leitura" }, async () => {
      throw new Error(`relation "cliente" does not exist para ${EMAIL_SONDA}`);
    });
    const resposta = await GET(requisicao("/api/v1/x"), nada);
    expect(resposta.status).toBe(500);
    const texto = JSON.stringify(await resposta.clone().json());
    expect(texto).not.toContain("relation");
    expect(texto).not.toContain(EMAIL_SONDA);
    expect(texto).not.toMatch(/\bat\s.+\(/);
    const corpo = await json(resposta);
    expect(corpo.erro.codigo).toBe("ERRO_INTERNO");
    expect(corpo.erro.idRequisicao).toBe(resposta.headers.get("x-request-id"));
    const linha = JSON.parse(falsas.linhasDeLog.at(-1)!);
    expect(linha.idRequisicao).toBe(corpo.erro.idRequisicao);
    expect(linha.status).toBe(500);
  });
});

describe("definirRota: quem pediu desistiu", () => {
  beforeEach(() => falsas.entrarComo("dono"));

  const PATCH = definirRota({ limite: "escrita", corpo: corpoDeExemplo }, async () =>
    ok({ salvo: true }),
  );
  const corpoQueCai = (erro: Error) =>
    new ReadableStream({
      start(c) {
        c.error(erro);
      },
    });

  it("a página recarregada no meio do envio vira 499 no log, em nível info, e não 500", async () => {
    const resposta = await PATCH(
      new Request(`${ORIGEM}/api/v1/x`, {
        method: "PATCH",
        headers: { origin: ORIGEM, "content-type": "application/json" },
        body: corpoQueCai(new Error("aborted")),
        duplex: "half",
      } as RequestInit),
      nada,
    );
    expect(resposta.status).toBe(499);
    const linha = JSON.parse(falsas.linhasDeLog.at(-1)!);
    expect(linha).toMatchObject({ nivel: "info", status: 499, codigo: "CLIENTE_DESISTIU" });
    expect(linha.tipoDoErro).toBeUndefined();
  });

  it("o sinal do pedido cancelado também conta como desistência", async () => {
    const cancelado = new AbortController();
    cancelado.abort();
    const resposta = await PATCH(
      new Request(`${ORIGEM}/api/v1/x`, {
        method: "PATCH",
        headers: { origin: ORIGEM, "content-type": "application/json" },
        body: corpoQueCai(new Error("socket hang up")),
        duplex: "half",
        signal: cancelado.signal,
      } as RequestInit),
      nada,
    );
    expect(resposta.status).toBe(499);
  });

  it("falha na leitura com o pedido ainda vivo continua 500", async () => {
    const resposta = await PATCH(
      new Request(`${ORIGEM}/api/v1/x`, {
        method: "PATCH",
        headers: { origin: ORIGEM, "content-type": "application/json" },
        body: corpoQueCai(new Error("socket hang up")),
        duplex: "half",
      } as RequestInit),
      nada,
    );
    expect(resposta.status).toBe(500);
  });
});

describe("definirRota: rota pública", () => {
  it("não pede sessão e limita por IP real", async () => {
    const POST = definirRota(
      { publica: true, limite: "criar_conta", corpo: corpoDeExemplo },
      async ({ ctx, ip }) => {
        expect(ctx).toBeNull();
        return criado({ ip });
      },
    );
    const feita = () =>
      POST(
        requisicao("/api/v1/publico/contas", {
          metodo: "POST",
          corpo: { nome: "a" },
          cabecalhos: { "x-real-ip": "203.0.113.7", "x-forwarded-for": "9.9.9.9, 203.0.113.7" },
        }),
        nada,
      );
    for (let i = 0; i < 5; i++) expect((await feita()).status).toBe(201);
    expect((await feita()).status).toBe(429);
    expect(falsas.contadores.get("criar_conta:203.0.113.7")).toBe(6);
  });

  it("ipReal usa o x-real-ip e, sem ele, o último endereço do x-forwarded-for", () => {
    const com = (h: Record<string, string>) => ipReal(new Request("http://x.test", { headers: h }));
    expect(com({ "x-real-ip": "1.2.3.4" })).toBe("1.2.3.4");
    expect(com({ "x-forwarded-for": "8.8.8.8, 1.2.3.4" })).toBe("1.2.3.4");
    expect(com({})).toBe("desconhecido");
  });
});

describe("definirRota: ordem e log", () => {
  it("o log sai em JSON, com id, rota sem identificadores, status e latência, e sem dado pessoal", async () => {
    falsas.entrarComo("dono");
    const id = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const POST = definirRota(
      { limite: "escrita", corpo: z.strictObject({ email: z.string() }) },
      async () => criado({ ok: true }),
    );
    await POST(
      requisicao(`/api/v1/clientes/${id}/contatos?q=${EMAIL_SONDA}`, {
        metodo: "POST",
        corpo: { email: EMAIL_SONDA },
        cabecalhos: { cookie: "sb-token=segredo", authorization: "Bearer abc" },
      }),
      comParametros({ id }),
    );
    const bruto = falsas.linhasDeLog.join("\n");
    expect(bruto).not.toContain(EMAIL_SONDA);
    expect(bruto).not.toContain(CPF_SONDA);
    expect(bruto).not.toContain("segredo");
    expect(bruto).not.toContain(id);
    const linha = JSON.parse(falsas.linhasDeLog[0]!);
    expect(linha).toMatchObject({
      metodo: "POST",
      rota: "/api/v1/clientes/{id}/contatos",
      status: 201,
    });
    expect(typeof linha.latenciaMs).toBe("number");
    expect(linha.usuarioId).toBeTruthy();
  });

  it("a soma do escritório também conta nas rotas com sessão", async () => {
    falsas.entrarComo("dono");
    const GET = definirRota({ limite: "leitura" }, async () => ok({}));
    await GET(requisicao("/api/v1/x"), nada);
    expect([...falsas.contadores.keys()].some((k) => k.startsWith("escritorio:"))).toBe(true);
    expect([...falsas.contadores.keys()].some((k) => k.startsWith("leitura:"))).toBe(true);
  });
});

describe("definirRota: webhook (onda 2)", () => {
  const corpoDoEvento = z.object({ id: z.string() });
  const WEBHOOK = definirRota(
    { publica: true, webhook: true, limite: "webhook_asaas", corpo: corpoDoEvento },
    async ({ corpoBruto, corpo }) =>
      ok({
        bytes: corpoBruto?.byteLength ?? -1,
        id: corpo.id,
        texto: new TextDecoder().decode(corpoBruto ?? new Uint8Array()),
      }),
  );

  function chamada(corpo: string, cabecalhos: Record<string, string> = {}) {
    return new Request(`${ORIGEM}/api/v1/webhooks/x`, {
      method: "POST",
      headers: { "content-type": "application/json", ...cabecalhos },
      body: corpo,
    });
  }

  it("aceita POST sem Origin e entrega o corpo cru exato e o corpo validado", async () => {
    const bruto = '{"id":"evt_1",  "extra":true}';
    const resposta = await WEBHOOK(chamada(bruto), nada);
    expect(resposta.status).toBe(200);
    const { dados } = await json(resposta);
    expect(dados).toEqual({
      bytes: new TextEncoder().encode(bruto).byteLength,
      id: "evt_1",
      texto: bruto,
    });
  });

  it("aceita Origin de outro site, porque quem autentica é a assinatura no handler", async () => {
    const resposta = await WEBHOOK(
      chamada('{"id":"evt_2"}', { origin: "https://asaas.com" }),
      nada,
    );
    expect(resposta.status).toBe(200);
  });

  it("limita por IP: o lixo de um IP não bloqueia os outros", async () => {
    for (let i = 0; i < 300; i++) {
      const resposta = await WEBHOOK(
        chamada(`{"id":"evt_${i}"}`, { "x-real-ip": "10.0.0.1" }),
        nada,
      );
      expect(resposta.status).toBe(200);
    }
    const doMesmoIp = await WEBHOOK(chamada('{"id":"evt_x"}', { "x-real-ip": "10.0.0.1" }), nada);
    expect(doMesmoIp.status).toBe(429);
    const deOutroIp = await WEBHOOK(chamada('{"id":"evt_y"}', { "x-real-ip": "10.0.0.2" }), nada);
    expect(deOutroIp.status).toBe(200);
  });

  it("recusa o corpo grande antes de ler", async () => {
    const PEQUENO = definirRota(
      { publica: true, webhook: true, limite: "webhook_email", tamanhoMaximo: 10 },
      async () => ok({}),
    );
    const resposta = await PEQUENO(chamada('{"id":"um corpo grande demais"}'), nada);
    expect(resposta.status).toBe(413);
  });

  it("webhook sem rota pública é erro de programação, na definição", () => {
    expect(() => definirRota({ webhook: true, limite: "escrita" }, async () => ok({}))).toThrow(
      /webhook só existe em rota pública/,
    );
  });

  it("rota comum continua sem corpo cru", async () => {
    falsas.entrarComo("dono");
    const COMUM = definirRota(
      { limite: "escrita", corpo: corpoDeExemplo },
      async ({ corpoBruto }) => ok({ temBruto: corpoBruto !== null }),
    );
    const resposta = await COMUM(
      requisicao("/api/v1/x", { metodo: "POST", corpo: { nome: "a" } }),
      nada,
    );
    expect((await json(resposta)).dados).toEqual({ temBruto: false });
  });
});
