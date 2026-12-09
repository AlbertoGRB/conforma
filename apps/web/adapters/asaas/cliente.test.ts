import { describe, expect, it, vi } from "vitest";
import assinaturaCobrancas from "./fixtures/assinatura-cobrancas.json";
import assinaturaCriada from "./fixtures/assinatura-criada.json";
import assinaturaRemovida from "./fixtures/assinatura-removida.json";
import clienteCriado from "./fixtures/cliente-criado.json";
import cobrancaPendente from "./fixtures/cobranca-pendente.json";
import cobrancaRecebida from "./fixtures/cobranca-recebida.json";
import erroCnpjInvalido from "./fixtures/erro-cnpj-invalido.json";
import { criarClienteDoAsaas, ErroDoAsaas, situacaoDaCobrancaDoAsaas } from "./cliente";

const URL_SANDBOX = "https://api-sandbox.asaas.com/v3";
const CHAVE = "chave-so-de-teste";

/** Respostas gravadas: nenhuma chamada de rede acontece. */
function comResposta(status: number, corpo: unknown) {
  const buscar = vi.fn(async () => Response.json(corpo, { status }));
  const asaas = criarClienteDoAsaas({ url: URL_SANDBOX, chave: CHAVE, buscar });
  return { asaas, buscar };
}

function chamada(buscar: ReturnType<typeof vi.fn>, n = 0) {
  const [url, init] = buscar.mock.calls[n] as unknown as [string, RequestInit];
  return { url, init, corpo: init.body ? JSON.parse(String(init.body)) : undefined };
}

describe("criarCliente", () => {
  it("manda nome, CNPJ e e-mail com a chave no cabeçalho e devolve o id", async () => {
    const { asaas, buscar } = comResposta(200, clienteCriado);
    const criado = await asaas.criarCliente({
      nome: "Contabil Aurora Ltda",
      cnpj: "11222333000181",
      email: "financeiro@aurora.exemplo.test",
    });
    expect(criado).toEqual({ id: "cus_000005401844" });
    const { url, init, corpo } = chamada(buscar);
    expect(url).toBe(`${URL_SANDBOX}/customers`);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["access_token"]).toBe(CHAVE);
    expect(corpo).toEqual({
      name: "Contabil Aurora Ltda",
      cpfCnpj: "11222333000181",
      email: "financeiro@aurora.exemplo.test",
    });
  });
});

describe("criarAssinatura", () => {
  it("cria com billingType UNDEFINED (a pessoa escolhe na fatura), valor em reais e ciclo mensal", async () => {
    const { asaas, buscar } = comResposta(200, assinaturaCriada);
    const criada = await asaas.criarAssinatura({
      clienteId: "cus_000005401844",
      valorCentavos: 29790,
      primeiroVencimento: "2026-12-08",
      descricao: "Conforma - plano Escritorio",
      referencia: "ea000000-0000-4000-8000-000000000001",
    });
    expect(criada).toEqual({ id: "sub_vqzkjvhg6l3b0t4e" });
    const { url, corpo } = chamada(buscar);
    expect(url).toBe(`${URL_SANDBOX}/subscriptions`);
    expect(corpo).toMatchObject({
      customer: "cus_000005401844",
      billingType: "UNDEFINED",
      value: 297.9,
      nextDueDate: "2026-12-08",
      cycle: "MONTHLY",
    });
    expect(JSON.stringify(corpo)).not.toMatch(/creditCard|cardNumber/i);
  });
});

describe("buscarCobranca", () => {
  it("traduz a cobrança pendente", async () => {
    const { asaas, buscar } = comResposta(200, cobrancaPendente);
    expect(await asaas.buscarCobranca("pay_080225913251")).toEqual({
      id: "pay_080225913251",
      clienteId: "cus_000005401844",
      assinaturaId: "sub_vqzkjvhg6l3b0t4e",
      valorCentavos: 29790,
      vencimento: "2026-12-08",
      situacao: "pendente",
      forma: null,
      linkFatura: "https://sandbox.asaas.com/i/080225913251",
      pagaEm: null,
    });
    expect(chamada(buscar).url).toBe(`${URL_SANDBOX}/payments/pay_080225913251`);
    expect(chamada(buscar).init.method).toBe("GET");
  });

  it("traduz a cobrança recebida por Pix", async () => {
    const { asaas } = comResposta(200, cobrancaRecebida);
    expect(await asaas.buscarCobranca("pay_080225913251")).toMatchObject({
      situacao: "paga",
      forma: "PIX",
      pagaEm: "2026-12-07",
    });
  });

  it("recusa resposta sem os campos da cobrança", async () => {
    const { asaas } = comResposta(200, { id: "pay_1" });
    await expect(asaas.buscarCobranca("pay_1")).rejects.toThrow(ErroDoAsaas);
  });
});

describe("primeiraCobrancaDaAssinatura", () => {
  it("devolve a de vencimento mais antigo", async () => {
    const { asaas } = comResposta(200, assinaturaCobrancas);
    const primeira = await asaas.primeiraCobrancaDaAssinatura("sub_vqzkjvhg6l3b0t4e");
    expect(primeira?.id).toBe("pay_080225913251");
    expect(primeira?.linkFatura).toBe("https://sandbox.asaas.com/i/080225913251");
  });

  it("devolve nulo sem cobrança", async () => {
    const { asaas } = comResposta(200, { object: "list", data: [] });
    expect(await asaas.primeiraCobrancaDaAssinatura("sub_x")).toBeNull();
  });
});

describe("assinatura", () => {
  it("busca a assinatura", async () => {
    const { asaas } = comResposta(200, assinaturaCriada);
    expect(await asaas.buscarAssinatura("sub_vqzkjvhg6l3b0t4e")).toEqual({
      id: "sub_vqzkjvhg6l3b0t4e",
      clienteId: "cus_000005401844",
      ativa: true,
      valorCentavos: 29790,
      proximoVencimento: "2026-12-08",
    });
  });

  it("muda o valor sem mexer nas faturas que já existem", async () => {
    const { asaas, buscar } = comResposta(200, assinaturaCriada);
    await asaas.mudarValorDaAssinatura("sub_vqzkjvhg6l3b0t4e", 14900);
    const { url, init, corpo } = chamada(buscar);
    expect(url).toBe(`${URL_SANDBOX}/subscriptions/sub_vqzkjvhg6l3b0t4e`);
    expect(init.method).toBe("PUT");
    expect(corpo).toEqual({ value: 149, updatePendingPayments: false });
  });

  it("cancela, e assinatura que já não existe conta como cancelada", async () => {
    const { asaas, buscar } = comResposta(200, assinaturaRemovida);
    await asaas.cancelarAssinatura("sub_vqzkjvhg6l3b0t4e");
    expect(chamada(buscar).init.method).toBe("DELETE");
    const { asaas: semAssinatura } = comResposta(404, { errors: [{ code: "not_found" }] });
    await expect(semAssinatura.cancelarAssinatura("sub_x")).resolves.toBeUndefined();
  });
});

describe("falhas", () => {
  it("4xx é definitivo e carrega só o código do Asaas, nunca o corpo", async () => {
    const { asaas } = comResposta(400, erroCnpjInvalido);
    const erro = await asaas
      .criarCliente({ nome: "X", cnpj: "00000000000000", email: "a@exemplo.test" })
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroDoAsaas);
    expect(erro).toMatchObject({ status: 400, temporario: false, codigo: "invalid_customer" });
    expect((erro as Error).message).not.toMatch(/CNPJ|a@exemplo/);
  });

  it("401 com a chave errada não é temporário", async () => {
    const { asaas } = comResposta(401, { errors: [{ code: "invalid_access_token" }] });
    await expect(asaas.buscarCobranca("pay_1")).rejects.toMatchObject({
      status: 401,
      temporario: false,
    });
  });

  it.each([429, 500, 502, 503])("%i é temporário", async (status) => {
    const { asaas } = comResposta(status, {});
    await expect(asaas.buscarCobranca("pay_1")).rejects.toMatchObject({ status, temporario: true });
  });

  it("timeout vira erro temporário", async () => {
    const buscar = vi.fn(async (_url: unknown, init?: RequestInit) => {
      await new Promise((_, rejeitar) =>
        init?.signal?.addEventListener("abort", () => rejeitar(init.signal?.reason)),
      );
      return Response.json({});
    });
    const asaas = criarClienteDoAsaas({
      url: URL_SANDBOX,
      chave: CHAVE,
      timeoutMs: 20,
      buscar: buscar as unknown as typeof fetch,
    });
    await expect(asaas.buscarCobranca("pay_1")).rejects.toMatchObject({
      status: null,
      temporario: true,
      message: "O Asaas não respondeu a tempo.",
    });
  });

  it("falha de rede vira erro temporário", async () => {
    const buscar = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    const asaas = criarClienteDoAsaas({ url: URL_SANDBOX, chave: CHAVE, buscar });
    await expect(asaas.buscarCobranca("pay_1")).rejects.toMatchObject({ temporario: true });
  });

  it("a chamada leva um sinal de timeout", async () => {
    const { asaas, buscar } = comResposta(200, cobrancaPendente);
    await asaas.buscarCobranca("pay_1");
    expect(chamada(buscar).init.signal).toBeInstanceOf(AbortSignal);
  });
});

describe("situacaoDaCobrancaDoAsaas", () => {
  it.each([
    ["PENDING", "pendente"],
    ["AWAITING_RISK_ANALYSIS", "pendente"],
    ["CONFIRMED", "paga"],
    ["RECEIVED", "paga"],
    ["RECEIVED_IN_CASH", "paga"],
    ["OVERDUE", "vencida"],
    ["REFUNDED", "estornada"],
    ["CHARGEBACK_REQUESTED", "estornada"],
    ["DELETED", "cancelada"],
    ["STATUS_QUE_NAO_EXISTE", "pendente"],
  ])("%s vira %s", (status, esperado) => {
    expect(situacaoDaCobrancaDoAsaas(status)).toBe(esperado);
  });
});
