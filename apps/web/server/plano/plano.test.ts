import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as obterPainel, PATCH as trocar } from "@/app/api/v1/plano/route";
import { POST as assinar } from "@/app/api/v1/plano/assinar/route";
import { POST as cancelar } from "@/app/api/v1/plano/cancelar/route";
import { GET as cobrancas } from "@/app/api/v1/plano/cobrancas/route";
import { POST as webhook } from "@/app/api/v1/webhooks/asaas/route";
import { ErroDoAsaas } from "@/adapters/asaas/cliente";
import { usarDependencias } from "../dependencias";
import { comParametros, criarFalsas, requisicao, type Falsas } from "../testes/falsas";
import { usarDependenciasDoPlano } from "./dependencias";
import {
  criarFalsasDoPlano,
  PAGAMENTO_PENDENTE,
  TOKEN_DO_WEBHOOK,
  type FalsasDoPlano,
} from "./testes/falsas";

let falsas: Falsas;
let plano: FalsasDoPlano;
beforeEach(() => {
  falsas = criarFalsas();
  plano = criarFalsasDoPlano(falsas);
  usarDependencias(falsas);
  usarDependenciasDoPlano(plano);
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDoPlano(null);
});

const nada = comParametros({});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = async (r: Response) => (await r.json()) as Record<string, any>;

const chamarAssinar = (corpo: unknown = { plano: "escritorio" }) =>
  assinar(requisicao("/api/v1/plano/assinar", { metodo: "POST", corpo }), nada);
const chamarTrocar = (corpo: unknown) =>
  trocar(requisicao("/api/v1/plano", { metodo: "PATCH", corpo }), nada);
const chamarCancelar = (corpo: unknown = {}) =>
  cancelar(requisicao("/api/v1/plano/cancelar", { metodo: "POST", corpo }), nada);

/** O dono já assinou: a assinatura existe no Asaas e a primeira fatura foi paga. */
function jaAssinou(extra: Partial<FalsasDoPlano["dados"]["assinatura"]> = {}) {
  Object.assign(plano.dados.assinatura, {
    situacao: "ativa",
    asaasClienteId: "cus_000005401844",
    asaasAssinaturaId: "sub_vqzkjvhg6l3b0t4e",
    ...extra,
  });
}

describe("GET /api/v1/plano", () => {
  it.each(["dono", "analista", "leitura"] as const)(
    "%s vê plano, conta, uso e os três planos",
    async (papel) => {
      falsas.entrarComo(papel);
      const resposta = await obterPainel(requisicao("/api/v1/plano"), nada);
      expect(resposta.status).toBe(200);
      const { dados } = await json(resposta);
      expect(dados.conta).toEqual({
        plano: "escritorio",
        situacao: "teste",
        testeAte: "2026-12-08T12:00:00.000Z",
        proximoVencimento: null,
        planoProximo: null,
        somenteLeitura: false,
      });
      expect(dados.plano).toMatchObject({
        codigo: "escritorio",
        recomendado: true,
        limiteCnpjs: 60,
      });
      expect(dados.uso).toEqual({ cnpjs: 10, pessoas: 1 });
      expect(dados.planos.map((p: { codigo: string }) => p.codigo)).toEqual([
        "essencial",
        "escritorio",
        "carteira",
      ]);
      expect(dados.planos[2].precoCentavos).toBeNull();
      expect(JSON.stringify(dados)).not.toMatch(/asaas|cus_|sub_/i);
    },
  );

  it("conta suspensa vira somenteLeitura, e a leitura continua", async () => {
    plano.dados.assinatura.situacao = "suspensa";
    falsas.entrarComo("dono");
    const { dados } = await json(await obterPainel(requisicao("/api/v1/plano"), nada));
    expect(dados.conta).toMatchObject({ situacao: "suspensa", somenteLeitura: true });
  });
});

describe("POST /api/v1/plano/assinar", () => {
  it("só o dono assina: analista e leitura recebem 403 e nada sai para o Asaas", async () => {
    for (const papel of ["analista", "leitura"] as const) {
      falsas.entrarComo(papel);
      expect((await chamarAssinar()).status).toBe(403);
    }
    expect(plano.chamadasAoAsaas.criarCliente).not.toHaveBeenCalled();
  });

  it("cria cliente e assinatura no Asaas, grava a primeira fatura e devolve o link (201)", async () => {
    falsas.entrarComo("dono");
    falsas.dados.escritorios[0]!.emailContato = "financeiro@aurora.exemplo.test";
    const resposta = await chamarAssinar();
    expect(resposta.status).toBe(201);
    expect((await json(resposta)).dados).toEqual({ faturaUrl: PAGAMENTO_PENDENTE.linkFatura });

    expect(plano.chamadasAoAsaas.criarCliente).toHaveBeenCalledWith({
      nome: "Contábil Aurora",
      cnpj: "11222333000181",
      email: "financeiro@aurora.exemplo.test",
    });
    expect(plano.chamadasAoAsaas.criarAssinatura).toHaveBeenCalledWith(
      expect.objectContaining({
        clienteId: "cus_000005401844",
        valorCentavos: 29790,
        // durante o teste, a primeira fatura vence quando o teste acaba (08/12/2026 às 09h)
        primeiroVencimento: "2026-12-08",
      }),
    );
    expect(plano.dados.assinatura).toMatchObject({
      asaasClienteId: "cus_000005401844",
      asaasAssinaturaId: "sub_vqzkjvhg6l3b0t4e",
      plano: "escritorio",
      // a conta continua em teste: quem a libera é o pagamento confirmado
      situacao: "teste",
    });
    expect(plano.dados.cobrancas).toHaveLength(1);
    expect(plano.dados.cobrancas[0]).toMatchObject({
      asaasId: "pay_080225913251",
      situacao: "pendente",
    });
  });

  it("sem e-mail de contato usa o e-mail de quem assina", async () => {
    falsas.entrarComo("dono");
    await chamarAssinar();
    expect(plano.chamadasAoAsaas.criarCliente).toHaveBeenCalledWith(
      expect.objectContaining({ email: "dono@exemplo.test" }),
    );
  });

  it("plano sem preço é recusado (422) e nada sai para o Asaas", async () => {
    falsas.entrarComo("dono");
    const resposta = await chamarAssinar({ plano: "carteira" });
    expect(resposta.status).toBe(422);
    const { erro } = await json(resposta);
    expect(erro.codigo).toBe("REGRA_DE_NEGOCIO");
    expect(erro.detalhes).toEqual([{ campo: "plano", codigo: "PRECO_EM_DEFINICAO" }]);
    expect(plano.chamadasAoAsaas.criarCliente).not.toHaveBeenCalled();
    expect(plano.dados.assinatura.asaasAssinaturaId).toBeNull();
  });

  it("plano que não existe é 400, e corpo com campo a mais também", async () => {
    falsas.entrarComo("dono");
    expect((await chamarAssinar({ plano: "premium" })).status).toBe(400);
    expect((await chamarAssinar({ plano: "escritorio", precoCentavos: 1 })).status).toBe(400);
  });

  it("assinar de novo devolve a fatura que está aberta, sem criar outra assinatura", async () => {
    falsas.entrarComo("dono");
    await chamarAssinar();
    plano.chamadasAoAsaas.criarAssinatura.mockClear();
    const segunda = await chamarAssinar();
    expect(segunda.status).toBe(201);
    expect((await json(segunda)).dados.faturaUrl).toBe(PAGAMENTO_PENDENTE.linkFatura);
    expect(plano.chamadasAoAsaas.criarAssinatura).not.toHaveBeenCalled();
  });

  it("quem já assina e está em dia recebe 422 ASSINATURA_ATIVA", async () => {
    jaAssinou();
    falsas.entrarComo("dono");
    const resposta = await chamarAssinar();
    expect(resposta.status).toBe(422);
    expect((await json(resposta)).erro.detalhes).toEqual([
      { campo: "plano", codigo: "ASSINATURA_ATIVA" },
    ]);
  });

  it("teste vencido (conta suspensa) ainda pode assinar: a rota não exige conta ativa", async () => {
    plano.dados.assinatura.situacao = "suspensa";
    plano.dados.assinatura.testeAte = "2026-11-01T12:00:00.000Z";
    falsas.entrarComo("dono");
    expect((await chamarAssinar()).status).toBe(201);
    // fora do teste, a primeira fatura vence hoje (24/11/2026)
    expect(plano.chamadasAoAsaas.criarAssinatura).toHaveBeenCalledWith(
      expect.objectContaining({ primeiroVencimento: "2026-11-24" }),
    );
    expect(plano.dados.assinatura.situacao).toBe("suspensa");
  });

  it("conta cancelada assina de novo: limpa o cancelamento e fica só leitura até o pagamento", async () => {
    jaAssinou({
      situacao: "cancelada",
      canceladaEm: "2026-11-20T12:00:00.000Z",
      apagarEm: "2027-02-18T12:00:00.000Z",
    });
    falsas.entrarComo("dono");
    expect((await chamarAssinar()).status).toBe(201);
    expect(plano.dados.assinatura).toMatchObject({
      situacao: "suspensa",
      canceladaEm: null,
      apagarEm: null,
    });
    // o cliente do Asaas já existia e é reaproveitado
    expect(plano.chamadasAoAsaas.criarCliente).not.toHaveBeenCalled();
  });

  it("Asaas fora do ar: 500 com mensagem de tentar de novo, e nada fica gravado", async () => {
    plano.chamadasAoAsaas.criarCliente.mockRejectedValue(
      new ErroDoAsaas("O Asaas não respondeu a tempo.", null, true),
    );
    falsas.entrarComo("dono");
    const resposta = await chamarAssinar();
    expect(resposta.status).toBe(500);
    const { erro } = await json(resposta);
    expect(erro.mensagem).toMatch(/Tente de novo em instantes/);
    expect(plano.dados.assinatura.asaasAssinaturaId).toBeNull();
    expect(plano.dados.cobrancas).toHaveLength(0);
  });

  it("o corpo da recusa do Asaas nunca chega à resposta nem ao log", async () => {
    plano.chamadasAoAsaas.criarCliente.mockRejectedValue(
      new ErroDoAsaas("O Asaas recusou a chamada (400).", 400, false, "invalid_customer"),
    );
    falsas.entrarComo("dono");
    const resposta = await chamarAssinar();
    expect(resposta.status).toBe(500);
    expect(JSON.stringify(await json(resposta))).not.toMatch(
      /invalid_customer|Aurora|11222333000181/,
    );
    expect(falsas.linhasDeLog.join("")).not.toMatch(/Aurora|11222333000181|financeiro@/);
  });
});

describe("PATCH /api/v1/plano", () => {
  it("leitura e analista não trocam o plano (403)", async () => {
    for (const papel of ["leitura", "analista"] as const) {
      falsas.entrarComo(papel);
      expect((await chamarTrocar({ plano: "essencial" })).status).toBe(403);
    }
    expect(plano.dados.assinatura.plano).toBe("escritorio");
  });

  it("subir vale na hora e muda o valor das próximas faturas", async () => {
    jaAssinou({ plano: "essencial" });
    plano.dados.planos[2]!.precoCentavos = 59900;
    falsas.entrarComo("dono");
    const resposta = await chamarTrocar({ plano: "carteira" });
    expect(resposta.status).toBe(200);
    expect((await json(resposta)).dados).toMatchObject({ plano: "carteira", planoProximo: null });
    expect(plano.chamadasAoAsaas.mudarValorDaAssinatura).toHaveBeenCalledWith(
      "sub_vqzkjvhg6l3b0t4e",
      59900,
    );
    expect(plano.dados.assinatura.plano).toBe("carteira");
  });

  it("subir para plano sem preço é recusado e nada muda", async () => {
    jaAssinou();
    falsas.entrarComo("dono");
    const resposta = await chamarTrocar({ plano: "carteira" });
    expect(resposta.status).toBe(422);
    expect((await json(resposta)).erro.detalhes).toEqual([
      { campo: "plano", codigo: "PRECO_EM_DEFINICAO" },
    ]);
    expect(plano.dados.assinatura.plano).toBe("escritorio");
  });

  it("descer com o uso dentro do limite agenda a troca para o ciclo seguinte", async () => {
    jaAssinou();
    plano.dados.uso = { cnpjs: 20, pessoas: 2 };
    falsas.entrarComo("dono");
    const resposta = await chamarTrocar({ plano: "essencial" });
    expect(resposta.status).toBe(200);
    expect((await json(resposta)).dados).toMatchObject({
      plano: "escritorio",
      planoProximo: "essencial",
    });
    expect(plano.chamadasAoAsaas.mudarValorDaAssinatura).toHaveBeenCalledWith(
      "sub_vqzkjvhg6l3b0t4e",
      14900,
    );
  });

  it("descer com o uso acima do limite é recusado, dizendo o que sobra", async () => {
    jaAssinou();
    plano.dados.uso = { cnpjs: 46, pessoas: 4 };
    falsas.entrarComo("dono");
    const resposta = await chamarTrocar({ plano: "essencial" });
    expect(resposta.status).toBe(422);
    const { erro } = await json(resposta);
    expect(erro.codigo).toBe("REGRA_DE_NEGOCIO");
    expect(erro.mensagem).toBe(
      "Para descer para o plano Essencial, libere 26 CNPJs e 2 pessoas antes.",
    );
    expect(erro.detalhes).toEqual([
      { campo: "cnpjs", codigo: "LIMITE_DO_PLANO" },
      { campo: "pessoas", codigo: "LIMITE_DO_PLANO" },
    ]);
    expect(plano.chamadasAoAsaas.mudarValorDaAssinatura).not.toHaveBeenCalled();
    expect(plano.dados.assinatura.planoProximo).toBeNull();
  });

  it("durante o teste, descer vale na hora e não fala com o Asaas", async () => {
    plano.dados.uso = { cnpjs: 5, pessoas: 1 };
    falsas.entrarComo("dono");
    expect((await chamarTrocar({ plano: "essencial" })).status).toBe(200);
    expect(plano.dados.assinatura).toMatchObject({ plano: "essencial", planoProximo: null });
    expect(plano.chamadasAoAsaas.mudarValorDaAssinatura).not.toHaveBeenCalled();
  });

  it("escolher o plano atual desfaz a descida agendada", async () => {
    jaAssinou({ planoProximo: "essencial" });
    falsas.entrarComo("dono");
    expect((await chamarTrocar({ plano: "escritorio" })).status).toBe(200);
    expect(plano.dados.assinatura.planoProximo).toBeNull();
    expect(plano.chamadasAoAsaas.mudarValorDaAssinatura).toHaveBeenCalledWith(
      "sub_vqzkjvhg6l3b0t4e",
      29790,
    );
  });

  it("conta cancelada não troca de plano", async () => {
    jaAssinou({ situacao: "cancelada" });
    falsas.entrarComo("dono");
    expect((await chamarTrocar({ plano: "essencial" })).status).toBe(422);
  });

  it("conta suspensa pode trocar de plano: a rota não exige conta ativa", async () => {
    jaAssinou({ situacao: "suspensa" });
    plano.dados.uso = { cnpjs: 5, pessoas: 1 };
    falsas.entrarComo("dono");
    expect((await chamarTrocar({ plano: "essencial" })).status).toBe(200);
  });
});

describe("POST /api/v1/plano/cancelar", () => {
  it("só o dono cancela", async () => {
    falsas.entrarComo("analista");
    expect((await chamarCancelar()).status).toBe(403);
    expect(plano.dados.assinatura.situacao).toBe("teste");
  });

  it("para a cobrança no Asaas, deixa a conta só leitura e marca a exclusão para 90 dias depois", async () => {
    jaAssinou();
    falsas.entrarComo("dono");
    const resposta = await chamarCancelar({ motivo: "Vamos parar por enquanto" });
    expect(resposta.status).toBe(200);
    expect((await json(resposta)).dados).toMatchObject({
      situacao: "cancelada",
      somenteLeitura: true,
    });
    expect(plano.chamadasAoAsaas.cancelarAssinatura).toHaveBeenCalledWith("sub_vqzkjvhg6l3b0t4e");
    expect(plano.dados.assinatura).toMatchObject({
      situacao: "cancelada",
      canceladaEm: "2026-11-24T12:00:00.000Z",
      apagarEm: "2027-02-22T12:00:00.000Z",
    });
  });

  it("cancelar durante o teste não chama o Asaas", async () => {
    falsas.entrarComo("dono");
    expect((await chamarCancelar()).status).toBe(200);
    expect(plano.chamadasAoAsaas.cancelarAssinatura).not.toHaveBeenCalled();
    expect(plano.dados.assinatura.situacao).toBe("cancelada");
  });

  it("cancelar duas vezes não muda a data nem chama o Asaas de novo", async () => {
    jaAssinou();
    falsas.entrarComo("dono");
    await chamarCancelar();
    const antes = { ...plano.dados.assinatura };
    plano.chamadasAoAsaas.cancelarAssinatura.mockClear();
    expect((await chamarCancelar()).status).toBe(200);
    expect(plano.dados.assinatura).toEqual(antes);
    expect(plano.chamadasAoAsaas.cancelarAssinatura).not.toHaveBeenCalled();
  });

  it("se o Asaas falha, a conta não é cancelada (senão a cobrança continuaria)", async () => {
    jaAssinou();
    plano.chamadasAoAsaas.cancelarAssinatura.mockRejectedValue(
      new ErroDoAsaas("O Asaas não respondeu a tempo.", null, true),
    );
    falsas.entrarComo("dono");
    expect((await chamarCancelar()).status).toBe(500);
    expect(plano.dados.assinatura.situacao).toBe("ativa");
    expect(plano.dados.assinatura.canceladaEm).toBeNull();
  });

  it("o motivo passa de 500 caracteres: 400", async () => {
    falsas.entrarComo("dono");
    expect((await chamarCancelar({ motivo: "x".repeat(501) })).status).toBe(400);
  });
});

describe("GET /api/v1/plano/cobrancas", () => {
  const fatura = (n: number) => ({
    id: `c${n}`,
    asaasId: `pay_${n}`,
    valorCentavos: 29790,
    vencimento: `2026-12-0${n}`,
    situacao: "pendente" as const,
    forma: null,
    linkFatura: `https://sandbox.asaas.com/i/${n}`,
    pagaEm: null,
  });

  it("o dono lista as faturas com paginação, sem o id do Asaas", async () => {
    plano.dados.cobrancas.push(fatura(1), fatura(2), fatura(3));
    falsas.entrarComo("dono");
    const resposta = await cobrancas(requisicao("/api/v1/plano/cobrancas?porPagina=2"), nada);
    expect(resposta.status).toBe(200);
    const corpo = await json(resposta);
    expect(corpo.dados).toHaveLength(2);
    expect(corpo.paginacao).toMatchObject({ total: 3, totalDePaginas: 2, temMais: true });
    expect(JSON.stringify(corpo)).not.toMatch(/pay_/);
  });

  it("analista e leitura não veem faturas (403)", async () => {
    for (const papel of ["analista", "leitura"] as const) {
      falsas.entrarComo(papel);
      expect((await cobrancas(requisicao("/api/v1/plano/cobrancas"), nada)).status).toBe(403);
    }
  });

  it("a página tem teto de 100", async () => {
    falsas.entrarComo("dono");
    expect(
      (await cobrancas(requisicao("/api/v1/plano/cobrancas?porPagina=101"), nada)).status,
    ).toBe(400);
  });
});

describe("POST /api/v1/webhooks/asaas", () => {
  const evento = (id = "evt_1", extra: Record<string, unknown> = {}) => ({
    id,
    event: "PAYMENT_RECEIVED",
    dateCreated: "2026-12-07 10:00:00",
    payment: { id: "pay_080225913251", status: "RECEIVED", customer: "cus_000005401844" },
    ...extra,
  });
  const enviar = (corpo: unknown, token: string | null = TOKEN_DO_WEBHOOK) =>
    webhook(
      new Request("http://localhost:3000/api/v1/webhooks/asaas", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { "asaas-access-token": token } : {}),
        },
        body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
      }),
      nada,
    );

  it("não pede sessão nem Origin, grava o evento e enfileira para o worker (200)", async () => {
    const resposta = await enviar(evento());
    expect(resposta.status).toBe(200);
    expect(plano.dados.fila).toEqual(["evt_1"]);
    expect(plano.dados.eventos.get("evt_1")).toEqual({
      tipo: "PAYMENT_RECEIVED",
      objetoId: "pay_080225913251",
      processado: false,
    });
  });

  it("guarda o id da assinatura quando o evento é de assinatura", async () => {
    await enviar({ id: "evt_2", event: "SUBSCRIPTION_DELETED", subscription: { id: "sub_9" } });
    expect(plano.dados.eventos.get("evt_2")?.objetoId).toBe("sub_9");
  });

  it("token errado: 401, nada gravado e nada na fila", async () => {
    const resposta = await enviar(evento(), "token-errado");
    expect(resposta.status).toBe(401);
    expect((await json(resposta)).erro.codigo).toBe("SEM_SESSAO");
    expect(plano.dados.eventos.size).toBe(0);
    expect(plano.dados.fila).toEqual([]);
  });

  it("sem o cabeçalho: 401", async () => {
    expect((await enviar(evento(), null)).status).toBe(401);
  });

  it("token com o mesmo começo e tamanho diferente também é recusado", async () => {
    expect((await enviar(evento(), TOKEN_DO_WEBHOOK.slice(0, -1))).status).toBe(401);
    expect((await enviar(evento(), `${TOKEN_DO_WEBHOOK}x`)).status).toBe(401);
  });

  it("o token é conferido antes do corpo: lixo com token errado ainda é 401", async () => {
    expect((await enviar("isso nao e json", "token-errado")).status).toBe(401);
  });

  it("evento repetido ainda não processado enfileira de novo; processado, não", async () => {
    await enviar(evento());
    expect((await enviar(evento())).status).toBe(200);
    expect(plano.dados.fila).toEqual(["evt_1", "evt_1"]);
    plano.dados.eventos.get("evt_1")!.processado = true;
    expect((await enviar(evento())).status).toBe(200);
    expect(plano.dados.fila).toEqual(["evt_1", "evt_1"]);
    expect(plano.dados.eventos.size).toBe(1);
  });

  it("corpo que não é JSON ou sem id é 400, com o token certo", async () => {
    expect((await enviar("isso nao e json")).status).toBe(400);
    expect((await enviar({ event: "PAYMENT_RECEIVED" })).status).toBe(400);
    expect(plano.dados.fila).toEqual([]);
  });

  it("corpo acima de 256 KB é recusado (413)", async () => {
    const grande = evento("evt_grande", { enchimento: "x".repeat(257 * 1024) });
    expect((await enviar(grande)).status).toBe(413);
    expect(plano.dados.fila).toEqual([]);
  });

  it("passa de 300 por minuto: 429", async () => {
    let ultimo = 200;
    for (let i = 0; i < 301; i++) ultimo = (await enviar(evento(`evt_${i}`))).status;
    expect(ultimo).toBe(429);
  });
});
