import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { criarCanalEvolution, ErroEvolution } from "./cliente";

const gravada = (nome: string) =>
  readFileSync(new URL(`./fixtures/${nome}.json`, import.meta.url), "utf8");
const resposta = (nome: string, status = 200) =>
  new Response(gravada(nome), { status, headers: { "content-type": "application/json" } });

type Chamada = {
  url: string;
  metodo: string;
  cabecalhos: Headers;
  corpo: unknown;
  sinal: AbortSignal | null;
};

/** Falso de `fetch`: devolve as respostas na ordem e guarda o que foi pedido. */
function falsoFetch(...respostas: (Response | Error)[]) {
  const chamadas: Chamada[] = [];
  const fetcher = vi.fn(async (entrada: string | URL | Request, init?: RequestInit) => {
    chamadas.push({
      url: String(entrada),
      metodo: init?.method ?? "GET",
      cabecalhos: new Headers(init?.headers),
      corpo: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      sinal: init?.signal ?? null,
    });
    const proxima = respostas.shift();
    if (!proxima) throw new Error("resposta não combinada no teste");
    if (proxima instanceof Error) throw proxima;
    return proxima;
  });
  return { fetcher: fetcher as unknown as typeof fetch, chamadas };
}

const AGORA = new Date("2026-11-25T13:00:00.000Z");
const BASE = "http://evolution.railway.internal:8080";
const montar = (...respostas: (Response | Error)[]) => {
  const { fetcher, chamadas } = falsoFetch(...respostas);
  const canal = criarCanalEvolution({
    url: `${BASE}/`,
    chaveApi: "chave-global-de-teste",
    fetcher,
    agora: () => AGORA,
    esperar: async () => {},
  });
  return { canal, chamadas };
};
const webhook = {
  url: "https://app.conforma.test/api/v1/webhooks/whatsapp/conforma-9f2c",
  segredo: "segredo-do-webhook",
};

describe("criarInstancia", () => {
  it("cria com o webhook e o segredo no cabeçalho, e devolve o token da instância", async () => {
    const { canal, chamadas } = montar(resposta("criar-instancia", 201));
    const saida = await canal.criarInstancia("conforma-9f2c", webhook);
    expect(saida).toEqual({ token: "A3F1C2D4-0000-4000-8000-00000000AAAA" });
    const [chamada] = chamadas;
    expect(chamada?.url).toBe(`${BASE}/instance/create`);
    expect(chamada?.metodo).toBe("POST");
    expect(chamada?.cabecalhos.get("apikey")).toBe("chave-global-de-teste");
    expect(chamada?.corpo).toMatchObject({
      instanceName: "conforma-9f2c",
      integration: "WHATSAPP-BAILEYS",
      webhook: {
        url: webhook.url,
        headers: { "x-conforma-token": "segredo-do-webhook" },
        events: ["CONNECTION_UPDATE", "MESSAGES_UPSERT", "MESSAGES_UPDATE"],
      },
    });
  });

  it("entende o token no formato antigo ({ apikey })", async () => {
    const { canal } = montar(
      new Response(JSON.stringify({ hash: { apikey: "token-antigo" } }), { status: 201 }),
    );
    expect(await canal.criarInstancia("n", webhook)).toEqual({ token: "token-antigo" });
  });

  it("sem token na resposta é recusado", async () => {
    const { canal } = montar(new Response("{}", { status: 201 }));
    await expect(canal.criarInstancia("n", webhook)).rejects.toMatchObject({ tipo: "recusado" });
  });
});

describe("qrCode", () => {
  it("devolve a imagem e quando ela vence", async () => {
    const { canal, chamadas } = montar(resposta("qr-code"));
    const saida = await canal.qrCode("conforma-9f2c");
    expect(saida).toEqual({
      qr: expect.stringMatching(/^data:image\/png;base64,/),
      expiraEm: "2026-11-25T13:00:40.000Z",
    });
    expect(chamadas[0]?.url).toBe(`${BASE}/instance/connect/conforma-9f2c`);
  });

  it("base64 sem prefixo vira data:image/png;base64 pronto para o <img>", async () => {
    const { canal } = montar(
      new Response(JSON.stringify({ base64: "iVBORw0KGgo=" }), { status: 200 }),
    );
    expect(await canal.qrCode("conforma-9f2c")).toMatchObject({
      qr: "data:image/png;base64,iVBORw0KGgo=",
    });
  });

  it("instância já conectada não tem QR", async () => {
    const { canal } = montar(resposta("estado-conectado"));
    expect(await canal.qrCode("conforma-9f2c")).toEqual({ conectado: true });
  });

  it("tenta de novo quando o código ainda não nasceu", async () => {
    const { canal, chamadas } = montar(resposta("qr-ainda-sem-codigo"), resposta("qr-code"));
    expect(await canal.qrCode("conforma-9f2c")).toMatchObject({ qr: expect.any(String) });
    expect(chamadas).toHaveLength(2);
  });

  it("desiste depois de algumas tentativas sem código", async () => {
    const { canal } = montar(
      resposta("qr-ainda-sem-codigo"),
      resposta("qr-ainda-sem-codigo"),
      resposta("qr-ainda-sem-codigo"),
    );
    await expect(canal.qrCode("conforma-9f2c")).rejects.toMatchObject({ tipo: "indisponivel" });
  });
});

describe("situacao", () => {
  it.each([
    ["estado-conectado", "conectado"],
    ["estado-aguardando", "aguardando_qr"],
    ["estado-desconectado", "desconectado"],
  ])("%s vira %s", async (arquivo, esperado) => {
    const { canal, chamadas } = montar(resposta(arquivo));
    expect(await canal.situacao("conforma-9f2c")).toBe(esperado);
    expect(chamadas[0]?.url).toBe(`${BASE}/instance/connectionState/conforma-9f2c`);
  });

  it("instância que a Evolution não conhece está desconectada", async () => {
    const { canal } = montar(new Response("{}", { status: 404 }));
    expect(await canal.situacao("conforma-9f2c")).toBe("desconectado");
  });
});

describe("enviarTexto", () => {
  it("manda o número só com dígitos e devolve o id da mensagem", async () => {
    const { canal, chamadas } = montar(resposta("enviar-texto", 201));
    const saida = await canal.enviarTexto("conforma-9f2c", "+5511987651234", "Olá, tudo certo.");
    expect(saida).toEqual({ idMensagem: "3EB0C767D0F4A1B2C3D4" });
    expect(chamadas[0]?.url).toBe(`${BASE}/message/sendText/conforma-9f2c`);
    expect(chamadas[0]?.corpo).toEqual({ number: "5511987651234", text: "Olá, tudo certo." });
  });

  it("sem id na resposta é recusado", async () => {
    const { canal } = montar(new Response("{}", { status: 201 }));
    await expect(canal.enviarTexto("n", "+5511987651234", "x")).rejects.toMatchObject({
      tipo: "recusado",
    });
  });
});

describe("desconectar", () => {
  it("sai da sessão e apaga a instância", async () => {
    const { canal, chamadas } = montar(resposta("logout"), resposta("apagar-instancia"));
    await canal.desconectar("conforma-9f2c");
    expect(chamadas.map((c) => `${c.metodo} ${new URL(c.url).pathname}`)).toEqual([
      "DELETE /instance/logout/conforma-9f2c",
      "DELETE /instance/delete/conforma-9f2c",
    ]);
  });

  it("instância que já não existe não é erro", async () => {
    const { canal } = montar(
      new Response("{}", { status: 404 }),
      new Response("{}", { status: 404 }),
    );
    await expect(canal.desconectar("conforma-9f2c")).resolves.toBeUndefined();
  });

  it("logout recusado por já estar desconectado ainda apaga a instância", async () => {
    const { canal, chamadas } = montar(
      new Response("{}", { status: 400 }),
      resposta("apagar-instancia"),
    );
    await canal.desconectar("conforma-9f2c");
    expect(chamadas).toHaveLength(2);
  });
});

describe("falhas", () => {
  it("toda chamada leva timeout", async () => {
    const { canal, chamadas } = montar(resposta("estado-conectado"));
    await canal.situacao("conforma-9f2c");
    expect(chamadas[0]?.sinal).toBeInstanceOf(AbortSignal);
  });

  it("timeout vira indisponível", async () => {
    const { canal } = montar(new DOMException("The operation timed out.", "TimeoutError"));
    await expect(canal.situacao("conforma-9f2c")).rejects.toMatchObject({ tipo: "indisponivel" });
  });

  it("erro de rede vira indisponível", async () => {
    const { canal } = montar(new TypeError("fetch failed"));
    await expect(canal.situacao("conforma-9f2c")).rejects.toMatchObject({ tipo: "indisponivel" });
  });

  it("5xx vira indisponível", async () => {
    const { canal } = montar(new Response("{}", { status: 502 }));
    await expect(canal.situacao("conforma-9f2c")).rejects.toMatchObject({
      tipo: "indisponivel",
      status: 502,
    });
  });

  it("401 vira não autorizado", async () => {
    const { canal } = montar(resposta("nao-autorizado", 401));
    await expect(canal.situacao("conforma-9f2c")).rejects.toMatchObject({
      tipo: "nao_autorizado",
      status: 401,
    });
  });

  it("outro 4xx vira recusado", async () => {
    const { canal } = montar(new Response("{}", { status: 400 }));
    await expect(canal.enviarTexto("n", "+5511987651234", "x")).rejects.toMatchObject({
      tipo: "recusado",
    });
  });

  it("o erro nunca leva telefone nem texto da mensagem", async () => {
    const { canal } = montar(new Response("número 5511987651234 e texto secreto", { status: 400 }));
    const erro = await canal
      .enviarTexto("n", "+5511987651234", "texto secreto")
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroEvolution);
    expect(String((erro as Error).message)).not.toMatch(/5511987651234|secreto/);
  });
});
