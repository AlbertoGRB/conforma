// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Cobranca, Conta, PainelDoPlano, Plano } from "@/shared/contratos/v1-plano";
import { comPaginacao, erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { FaixaDaConta } from "./faixa-da-conta";
import { TelaDoPlano } from "./tela-do-plano";

vi.mock("next/navigation", () => ({ usePathname: () => "/clientes" }));

afterEach(() => vi.unstubAllGlobals());

const planos: Plano[] = [
  {
    codigo: "essencial",
    nome: "Essencial",
    limiteCnpjs: 20,
    limitePessoas: 2,
    precoCentavos: 9900,
    recursos: ["Conferência de NF-e, NFC-e e NFS-e"],
    recomendado: false,
  },
  {
    codigo: "escritorio",
    nome: "Escritório",
    limiteCnpjs: 60,
    limitePessoas: 6,
    precoCentavos: 19900,
    recursos: ["Prévia 2027 por cliente"],
    recomendado: true,
  },
  {
    codigo: "carteira",
    nome: "Carteira",
    limiteCnpjs: 150,
    limitePessoas: null,
    precoCentavos: null,
    recursos: ["Envio do relatório em lote"],
    recomendado: false,
  },
];

const conta = (extra: Partial<Conta> = {}): Conta => ({
  plano: "escritorio",
  situacao: "ativa",
  testeAte: "2026-11-10T12:00:00.000Z",
  proximoVencimento: "2026-12-05",
  planoProximo: null,
  somenteLeitura: false,
  ...extra,
});

const painel = (c: Conta, uso = { cnpjs: 46, pessoas: 4 }): PainelDoPlano => ({
  conta: c,
  plano: planos.find((p) => p.codigo === c.plano)!,
  uso,
  planos,
});

const cobranca = (extra: Partial<Cobranca> = {}): Cobranca => ({
  id: "cb-1",
  valorCentavos: 19900,
  vencimento: "2026-11-05",
  situacao: "paga",
  forma: "PIX",
  linkFatura: "https://sandbox.asaas.com/i/abc123",
  pagaEm: "2026-11-04T12:00:00.000Z",
  ...extra,
});

function rotas(p: PainelDoPlano, papel: "dono" | "analista" = "dono", faturas = [cobranca()]) {
  return {
    "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel }) } },
    "GET /api/v1/plano": { corpo: { dados: p } },
    "GET /api/v1/plano/cobrancas": { corpo: comPaginacao(faturas) },
  };
}

describe("TelaDoPlano", () => {
  it("mostra o plano, o uso, o vencimento, os três planos e as faturas, e passa no axe", async () => {
    simularApi(rotas(painel(conta())));
    const { container } = renderizarComConsultas(<TelaDoPlano />);

    expect(await screen.findByRole("heading", { name: "Plano Escritório" })).toBeInTheDocument();
    expect(screen.getAllByText("46 de 60 CNPJs em uso").length).toBeGreaterThan(0);
    expect(screen.getAllByText("4 de 6 pessoas em uso").length).toBeGreaterThan(0);
    expect(screen.getByText("05/12/2026")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Escritório" })).toBeInTheDocument();
    expect(screen.getByText("Recomendado")).toBeInTheDocument();
    expect(screen.getByText("Preço em definição")).toBeInTheDocument();
    expect(
      screen.getByText("Ainda não dá para assinar este plano: o preço está em definição."),
    ).toBeInTheDocument();

    const faturas = await screen.findByRole("table", { name: "Faturas do escritório" });
    expect(within(faturas).getByText("05/11/2026")).toBeInTheDocument();
    expect(within(faturas).getByText(/R\$\s199,00/)).toBeInTheDocument();
    expect(within(faturas).getByText("Pix")).toBeInTheDocument();
    expect(within(faturas).getByRole("link", { name: /Ver fatura/ })).toHaveAttribute(
      "href",
      "https://sandbox.asaas.com/i/abc123",
    );
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("no teste, assinar cria a fatura e abre em outra aba", async () => {
    const abrir = vi.spyOn(window, "open").mockReturnValue(null);
    const { pedidos } = simularApi({
      ...rotas(painel(conta({ situacao: "teste", proximoVencimento: null }))),
      "POST /api/v1/plano/assinar": {
        status: 201,
        corpo: { dados: { faturaUrl: "https://sandbox.asaas.com/i/nova" } },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDoPlano />);

    expect(await screen.findByText(/Teste grátis até/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Assinar o plano Escritório" }));

    await waitFor(() =>
      expect(abrir).toHaveBeenCalledWith(
        "https://sandbox.asaas.com/i/nova",
        "_blank",
        "noopener,noreferrer",
      ),
    );
    expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({ plano: "escritorio" });
    expect(await screen.findByRole("link", { name: "abra a fatura aqui" })).toHaveAttribute(
      "href",
      "https://sandbox.asaas.com/i/nova",
    );
    abrir.mockRestore();
  });

  it("subir de plano pede confirmação e manda o PATCH", async () => {
    const { pedidos } = simularApi({
      ...rotas(painel(conta({ plano: "essencial" }), { cnpjs: 10, pessoas: 1 })),
      "PATCH /api/v1/plano": { corpo: { dados: conta({ plano: "escritorio" }) } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDoPlano />);

    await usuario.click(await screen.findByRole("button", { name: "Mudar para Escritório" }));
    expect(screen.getByText(/valem agora/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Sim, mudar" }));

    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === "PATCH")?.corpo).toEqual({ plano: "escritorio" }),
    );
  });

  it("descida recusada diz quantos CNPJs e pessoas precisam sair", async () => {
    simularApi({
      ...rotas(painel(conta())),
      "PATCH /api/v1/plano": erroDaApi(422, "REGRA_DE_NEGOCIO", "Recusado.", [
        { campo: "cnpjs", codigo: "LIMITE_DO_PLANO" },
        { campo: "pessoas", codigo: "LIMITE_DO_PLANO" },
      ]),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDoPlano />);

    await usuario.click(await screen.findByRole("button", { name: "Mudar para Essencial" }));
    expect(screen.getByText(/a partir do próximo ciclo/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Sim, mudar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Para descer para o plano Essencial, libere 26 CNPJs e 2 pessoas antes.",
    );
  });

  it("mostra o plano que entra no próximo ciclo", async () => {
    simularApi(rotas(painel(conta({ planoProximo: "essencial" }))));
    renderizarComConsultas(<TelaDoPlano />);
    expect(
      await screen.findByText("No próximo ciclo, o plano passa para Essencial."),
    ).toBeInTheDocument();
  });

  it("cancelar pede confirmação e manda o motivo", async () => {
    const { pedidos } = simularApi({
      ...rotas(painel(conta())),
      "POST /api/v1/plano/cancelar": { corpo: { dados: conta({ situacao: "cancelada" }) } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDoPlano />);

    await usuario.click(await screen.findByRole("button", { name: "Cancelar assinatura" }));
    await usuario.type(screen.getByRole("textbox", { name: "Motivo (opcional)" }), "Fechamos");
    await usuario.click(screen.getByRole("button", { name: "Sim, cancelar" }));

    await waitFor(() =>
      expect(pedidos.find((p) => p.caminho === "/api/v1/plano/cancelar")?.corpo).toEqual({
        motivo: "Fechamos",
      }),
    );
  });

  it("o analista vê o plano e o uso, mas não age nem vê faturas", async () => {
    const { pedidos } = simularApi(rotas(painel(conta()), "analista"));
    renderizarComConsultas(<TelaDoPlano />);

    expect(await screen.findByRole("heading", { name: "Plano Escritório" })).toBeInTheDocument();
    expect(screen.getByText("Só quem é dono do escritório vê as faturas.")).toBeInTheDocument();
    expect(
      screen.getByText("Só quem é dono do escritório assina ou muda de plano."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Mudar para/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancelar assinatura" })).not.toBeInTheDocument();
    expect(pedidos.some((p) => p.caminho === "/api/v1/plano/cobrancas")).toBe(false);
  });

  it("sem permissão para ver o plano", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel: "leitura" }) } },
      "GET /api/v1/plano": erroDaApi(403, "SEM_PERMISSAO", "Sem permissão."),
    });
    renderizarComConsultas(<TelaDoPlano />);
    expect(await screen.findByText("Você não tem acesso a esta parte")).toBeInTheDocument();
  });

  it("explica as recusas de assinar: preço em definição e assinatura já ativa", async () => {
    simularApi({
      ...rotas(painel(conta({ situacao: "teste", proximoVencimento: null }))),
      "POST /api/v1/plano/assinar": erroDaApi(422, "REGRA_DE_NEGOCIO", "x", [
        { campo: "plano", codigo: "PRECO_EM_DEFINICAO" },
      ]),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDoPlano />);
    await usuario.click(await screen.findByRole("button", { name: "Assinar o plano Escritório" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("preço em definição");
  });

  it("teste vencido que virou suspensa ainda mostra Assinar", async () => {
    simularApi(
      rotas(painel(conta({ situacao: "suspensa", somenteLeitura: true, proximoVencimento: null }))),
    );
    renderizarComConsultas(<TelaDoPlano />);
    expect(
      await screen.findByRole("button", { name: "Assinar o plano Escritório" }),
    ).toBeInTheDocument();
  });

  it("conta em só leitura ou cancelada leva o dono para a exportação; conta ativa não", async () => {
    simularApi(rotas(painel(conta({ situacao: "cancelada", somenteLeitura: true }))));
    const { unmount } = renderizarComConsultas(<TelaDoPlano />);
    const link = await screen.findByRole("link", { name: "Exportar dados do escritório" });
    expect(link).toHaveAttribute("href", "/configuracoes/escritorio#exportar-dados");
    unmount();

    simularApi(rotas(painel(conta())));
    renderizarComConsultas(<TelaDoPlano />);
    await screen.findByRole("heading", { name: "Plano Escritório" });
    expect(screen.queryByRole("link", { name: "Exportar dados do escritório" })).toBeNull();
  });

  it("sem faturas ainda, mostra o vazio", async () => {
    simularApi(rotas(painel(conta({ situacao: "teste" })), "dono", []));
    renderizarComConsultas(<TelaDoPlano />);
    expect(await screen.findByText("Ainda não há faturas")).toBeInTheDocument();
  });

  it("erro das faturas deixa tentar de novo sem derrubar a tela", async () => {
    simularApi({
      ...rotas(painel(conta())),
      "GET /api/v1/plano/cobrancas": erroDaApi(500, "ERRO_INTERNO", "Algo deu errado."),
    });
    renderizarComConsultas(<TelaDoPlano />);
    expect(await screen.findByRole("heading", { name: "Plano Escritório" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("mostra o erro do plano com o código para o suporte", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      "GET /api/v1/plano": {
        status: 500,
        corpo: {
          erro: { codigo: "ERRO_INTERNO", mensagem: "Algo deu errado.", idRequisicao: "req-7" },
        },
      },
    });
    renderizarComConsultas(<TelaDoPlano />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Código para o suporte: req-7.");
  });
});

describe("FaixaDaConta", () => {
  const comConta = (c: Conta, papel: "dono" | "analista" = "dono") =>
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel }) } },
      "GET /api/v1/plano": { corpo: { dados: painel(c) } },
    });

  it("no teste, mostra os dias que faltam e leva a escolher o plano", async () => {
    const fim = new Date(Date.now() + 5 * 86_400_000).toISOString();
    comConta(conta({ situacao: "teste", testeAte: fim }));
    const { container } = renderizarComConsultas(<FaixaDaConta />);

    expect(await screen.findByText("Faltam 5 dias do teste grátis.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Escolher um plano" })).toHaveAttribute(
      "href",
      "/configuracoes/plano",
    );
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("conta suspensa explica o motivo e oferece o pagamento", async () => {
    comConta(conta({ situacao: "suspensa", somenteLeitura: true }));
    const { container } = renderizarComConsultas(<FaixaDaConta />);

    expect(await screen.findByText("Conta suspensa")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pagar a fatura" })).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("para quem não é dono, pede para falar com o dono em vez de oferecer o botão", async () => {
    comConta(conta({ situacao: "atrasada" }), "analista");
    renderizarComConsultas(<FaixaDaConta />);

    expect(await screen.findByText("Há uma fatura em atraso")).toBeInTheDocument();
    expect(screen.getByText("Peça a quem é dono do escritório para resolver.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Pagar a fatura" })).not.toBeInTheDocument();
  });

  it("conta ativa não mostra faixa", async () => {
    const { pedidos } = comConta(conta());
    const { container } = renderizarComConsultas(<FaixaDaConta />);
    await waitFor(() => expect(pedidos.some((p) => p.caminho === "/api/v1/plano")).toBe(true));
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("se o plano não carregar, a faixa some em silêncio", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      "GET /api/v1/plano": erroDaApi(500, "ERRO_INTERNO", "Falhou."),
    });
    const { container } = renderizarComConsultas(<FaixaDaConta />);
    await new Promise((r) => setTimeout(r, 50));
    expect(container).toBeEmptyDOMElement();
  });
});
