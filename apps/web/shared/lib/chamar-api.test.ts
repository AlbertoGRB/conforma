import { afterEach, describe, expect, it, vi } from "vitest";
import { ErroDeApi, chamarApi, chamarApiLista, mensagemParaPessoa } from "./chamar-api";

function responder(corpo: unknown, status = 200) {
  const fetchSimulado = vi.fn().mockResolvedValue(
    new Response(corpo === undefined ? null : JSON.stringify(corpo), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
  vi.stubGlobal("fetch", fetchSimulado);
  return fetchSimulado;
}

afterEach(() => vi.unstubAllGlobals());

describe("chamarApi", () => {
  it("devolve o conteúdo de dados", async () => {
    responder({ dados: { id: "1" } });
    await expect(chamarApi<{ id: string }>("/api/v1/eu")).resolves.toEqual({ id: "1" });
  });

  it("manda o corpo em JSON com o método pedido", async () => {
    const fetchSimulado = responder({ dados: {} }, 201);
    await chamarApi("/api/v1/clientes", { metodo: "POST", corpo: { cnpj: "x" } });
    const [, init] = fetchSimulado.mock.calls[0]!;
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ cnpj: "x" }));
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
  });

  it("aceita 204 sem corpo", async () => {
    responder(undefined, 204);
    await expect(chamarApi("/api/v1/sessao", { metodo: "DELETE" })).resolves.toBeUndefined();
  });

  it("recusa caminho fora de /api/v1", async () => {
    responder({ dados: {} });
    await expect(chamarApi("https://outro.test/x")).rejects.toThrow(/api\/v1/);
  });

  it("interpreta o envelope de erro com os detalhes por campo", async () => {
    responder(
      {
        erro: {
          codigo: "VALIDACAO",
          mensagem: "Confira os campos.",
          detalhes: [{ campo: "email", codigo: "invalid_format" }],
          idRequisicao: "req-1",
        },
      },
      400,
    );
    const erro = await chamarApi("/api/v1/publico/sessoes").catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroDeApi);
    expect(erro).toMatchObject({
      codigo: "VALIDACAO",
      status: 400,
      detalhes: [{ campo: "email", codigo: "invalid_format" }],
      idRequisicao: "req-1",
    });
  });

  it("vira REDE quando o fetch falha", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("falhou")));
    await expect(chamarApi("/api/v1/eu")).rejects.toMatchObject({ codigo: "REDE" });
  });

  it("vira ERRO_INTERNO quando a resposta de erro não é um envelope", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 502 })));
    await expect(chamarApi("/api/v1/eu")).rejects.toMatchObject({ codigo: "ERRO_INTERNO" });
  });
});

describe("chamarApiLista", () => {
  it("devolve dados e paginação", async () => {
    const paginacao = { total: 1, pagina: 1, porPagina: 20, totalDePaginas: 1, temMais: false };
    responder({ dados: [{ id: "1" }], paginacao });
    await expect(chamarApiLista("/api/v1/clientes")).resolves.toEqual({
      dados: [{ id: "1" }],
      paginacao,
    });
  });
});

describe("mensagemParaPessoa", () => {
  it("LIMITE pede para tentar de novo em instantes", () => {
    const erro = new ErroDeApi({ codigo: "LIMITE", mensagem: "x", status: 429 });
    expect(mensagemParaPessoa(erro)).toBe("Muitas tentativas, tente de novo em instantes.");
  });

  it("ERRO_INTERNO mostra o código da requisição para o suporte", () => {
    const erro = new ErroDeApi({
      codigo: "ERRO_INTERNO",
      mensagem: "Algo deu errado.",
      status: 500,
      idRequisicao: "req-9",
    });
    expect(mensagemParaPessoa(erro)).toBe("Algo deu errado. Código para o suporte: req-9.");
  });

  it("conta suspensa explica que a conta está só para leitura", () => {
    const erro = new ErroDeApi({
      codigo: "REGRA_DE_NEGOCIO",
      mensagem: "Conta suspensa.",
      status: 422,
      detalhes: [{ campo: "conta", codigo: "CONTA_SUSPENSA" }],
    });
    expect(mensagemParaPessoa(erro)).toContain("só para leitura");
    expect(mensagemParaPessoa(erro)).toContain("aba Plano");
  });

  it("usa a mensagem do servidor nos outros casos", () => {
    const erro = new ErroDeApi({ codigo: "DUPLICADO", mensagem: "Já existe.", status: 409 });
    expect(mensagemParaPessoa(erro)).toBe("Já existe.");
  });

  it("aceita erro que não veio da API", () => {
    expect(mensagemParaPessoa(new Error("x"))).toBe("Algo deu errado. Tente de novo.");
  });
});
