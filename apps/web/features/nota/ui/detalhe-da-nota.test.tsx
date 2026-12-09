// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ItemComparado } from "@conforma/dominio/analise";
import type { AnaliseDaNota } from "@/shared/contratos/v1-analise";
import type { DadosDaNota } from "@/shared/contratos/v1-aviso";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { dadosDaNotaExemplo } from "@/features/aviso/model/fixtures";
import { analiseComPendencia, ID_CAUSA, ID_CLIENTE, ID_NOTA } from "../model/fixtures";
import { DetalheDaNota } from "./detalhe-da-nota";

afterEach(() => vi.unstubAllGlobals());

const valores = (ibs: string, cbs: string) => ({
  baseCalculo: "100.00",
  ibsUf: null,
  ibsMun: null,
  ibs: { aliquota: "0.10", valor: ibs },
  cbs: { aliquota: "0.90", valor: cbs },
});

function itemQueDiverge(n: number): ItemComparado {
  return {
    n,
    situacao: "conferido",
    estadoNoMotor: null,
    codigosDoMotor: [],
    baseDoMotor: "100.00",
    declarado: valores("0.10", "0.91"),
    motor: valores("0.10", "0.90"),
    memoriaDeCalculo: { passo: "cbs", formula: "base x aliquota" },
  };
}

const rotas = (
  analise: AnaliseDaNota,
  papel: "dono" | "analista" | "leitura" = "dono",
  dados: DadosDaNota = dadosDaNotaExemplo,
) => ({
  "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel }) } },
  [`GET /api/v1/notas/${ID_NOTA}/analise`]: { corpo: { dados: analise } },
  [`GET /api/v1/notas/${ID_NOTA}/dados`]: { corpo: { dados } },
});

const comItens = (itens: ItemComparado[]): AnaliseDaNota => ({ ...analiseComPendencia, itens });

describe("DetalheDaNota", () => {
  it("mostra o lado a lado com diferença, a pendência e passa no axe", async () => {
    simularApi(rotas(comItens([itemQueDiverge(1)])));
    const { container } = renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);

    expect(await screen.findByRole("heading", { name: "NF-e 18.204" })).toBeInTheDocument();
    const linha = (await screen.findByText(/Caixa de parafusos/)).closest("tr")!;
    expect(within(linha).getByText("Diverge")).toBeInTheDocument();
    expect(screen.getByText("Bloqueia")).toBeInTheDocument();
    expect(
      screen.getAllByText("O total da nota não fecha com a soma dos itens").length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/Analisada em/)).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("a pendência mostra o código do motor quando o motor apontou um", async () => {
    const [p] = analiseComPendencia.pendencias;
    simularApi(
      rotas({
        ...analiseComPendencia,
        pendencias: [{ ...p!, dados: { ...p!.dados, codigoDoMotor: "E-0142" } }],
      }),
    );
    renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);
    expect(await screen.findByText("E-0142")).toBeInTheDocument();
    expect(screen.getByText(/Código do motor/)).toBeInTheDocument();
  });

  it("sem código do motor, a pendência não mostra a linha vazia", async () => {
    simularApi(rotas(analiseComPendencia));
    renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);
    await screen.findByRole("heading", { name: "NF-e 18.204" });
    expect(screen.queryByText(/Código do motor/)).not.toBeInTheDocument();
  });

  it("sem diferença: conforme, sem pendência, e nunca diz 'Diverge'", async () => {
    const analise: AnaliseDaNota = {
      ...analiseComPendencia,
      nota: {
        ...analiseComPendencia.nota,
        resultado: "conforme",
        pendenciasAbertas: 0,
        piorSeveridade: null,
      },
      itens: [{ ...itemQueDiverge(1), declarado: valores("0.10", "0.90") }],
      pendencias: [],
    };
    simularApi(rotas(analise));
    const { container } = renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);

    expect(
      await screen.findByText("Conforme", { selector: "[data-resultado]" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Nenhuma pendência nesta nota.")).toBeInTheDocument();
    expect(screen.queryByText("Diverge")).not.toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("não apurado é o terceiro estado: diz o motivo e não usa o rótulo de conforme", async () => {
    const analise: AnaliseDaNota = {
      ...analiseComPendencia,
      nota: {
        ...analiseComPendencia.nota,
        resultado: "nao_apurado",
        motivosNaoApurado: ["regime_ausente"],
        pendenciasAbertas: 0,
        piorSeveridade: null,
      },
      pendencias: [],
      naoApurado: [
        { item: null, motivo: "regime_ausente", codigoDoMotor: null, descricao: "Regime ausente" },
      ],
      itens: [{ ...itemQueDiverge(1), situacao: "nao_apurado", motor: null }],
    };
    simularApi(rotas(analise));
    const { container } = renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);

    const selo = await screen.findByText("Não apurado", { selector: "[data-resultado]" });
    expect(selo).toHaveAttribute("data-resultado", "nao_apurado");
    expect(screen.queryByText("Conforme")).not.toBeInTheDocument();
    expect(screen.queryByText("Nenhuma pendência nesta nota.")).not.toBeInTheDocument();
    expect(screen.getByText(/O que o Conforma não conseguiu conferir/)).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("nota simulada leva o selo Simulado", async () => {
    const analise: AnaliseDaNota = {
      ...analiseComPendencia,
      nota: { ...analiseComPendencia.nota, simulado: true },
    };
    simularApi(rotas(analise));
    renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);
    expect(await screen.findByText("Simulado")).toBeInTheDocument();
  });

  it("nota de 990 itens mostra de 50 em 50 e anuncia a contagem", async () => {
    const itens = Array.from({ length: 990 }, (_, i) => itemQueDiverge(i + 1));
    simularApi(rotas(comItens(itens)));
    renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);

    await screen.findByRole("heading", { name: "NF-e 18.204" });
    const tabela = screen.getByRole("table", { name: /Declarado na nota e recalculado/ });
    expect(within(tabela).getAllByRole("row")).toHaveLength(1 + 50);
    expect(screen.getByText("Mostrando 50 de 990 itens")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Mostrar mais 50 itens" }));
    expect(within(tabela).getAllByRole("row")).toHaveLength(1 + 100);
    expect(screen.getByText("Mostrando 100 de 990 itens")).toBeInTheDocument();
  });

  it("leitura vê a nota e a análise, mas não tem Baixar XML nem Avisar", async () => {
    simularApi(rotas(comItens([itemQueDiverge(1)]), "leitura"));
    renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);

    await screen.findByRole("heading", { name: "NF-e 18.204" });
    expect(await screen.findByText(/Seu acesso é só para ver/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Baixar XML" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Avisar o cliente/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Marcar como corrigida/ })).not.toBeInTheDocument();
  });

  it("dono avisa pela causa e pela nota, e baixa o XML", async () => {
    const clique = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const { pedidos } = simularApi({
      ...rotas(comItens([itemQueDiverge(1)])),
      [`GET /api/v1/notas/${ID_NOTA}/xml`]: {
        corpo: {
          dados: {
            url: "https://armazenamento.test/x.xml?t=1",
            expiraEm: "2027-02-10T12:01:00.000Z",
          },
        },
      },
    });
    renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);

    const avisar = await screen.findByRole("link", { name: /Avisar o cliente/ });
    expect(avisar).toHaveAttribute(
      "href",
      `/clientes/${ID_CLIENTE}/avisar?causaId=${ID_CAUSA}&notaId=${ID_NOTA}`,
    );
    await userEvent.click(screen.getByRole("button", { name: "Baixar XML" }));
    await waitFor(() => expect(clique).toHaveBeenCalled());
    expect(pedidos.some((p) => p.caminho === `/api/v1/notas/${ID_NOTA}/xml`)).toBe(true);
    clique.mockRestore();
  });

  it("memória de cálculo do item aparece sob demanda", async () => {
    simularApi(rotas(comItens([itemQueDiverge(1)])));
    renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);
    await screen.findByRole("heading", { name: "NF-e 18.204" });
    await userEvent.click(screen.getByRole("button", { name: "Ver memória do item 1" }));
    expect(screen.getByText(/base x aliquota/)).toBeInTheDocument();
  });

  it("marcar como corrigida chama a rota e recarrega a análise", async () => {
    let chamadas = 0;
    const base = rotas(comItens([itemQueDiverge(1)]));
    const { pedidos } = simularApi({
      ...base,
      [`GET /api/v1/notas/${ID_NOTA}/analise`]: () => {
        chamadas += 1;
        return { corpo: { dados: analiseComPendencia } };
      },
      [`POST /api/v1/pendencias/${analiseComPendencia.pendencias[0]!.id}/corrigir`]: {
        corpo: { dados: { alteradas: 1 } },
      },
    });
    renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);
    await userEvent.click(await screen.findByRole("button", { name: "Marcar como corrigida" }));
    await waitFor(() => expect(chamadas).toBe(2));
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(true);
  });

  it("nota ainda sem análise explica a espera em vez de parecer tranquila", async () => {
    const analise: AnaliseDaNota = {
      ...analiseComPendencia,
      analise: null,
      espera: "na_fila",
      itens: [],
      pendencias: [],
    };
    simularApi(rotas(analise));
    renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);
    expect(await screen.findByText(/A análise desta nota está na fila/)).toBeInTheDocument();
    expect(screen.queryByText("Conforme")).not.toBeInTheDocument();
  });

  it("carregando e nota inexistente", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      [`GET /api/v1/notas/${ID_NOTA}/analise`]: erroDaApi(
        404,
        "NAO_ENCONTRADO",
        "Nota não encontrada.",
      ),
      [`GET /api/v1/notas/${ID_NOTA}/dados`]: erroDaApi(
        404,
        "NAO_ENCONTRADO",
        "Nota não encontrada.",
      ),
    });
    renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);
    expect(screen.getByRole("status")).toHaveTextContent("Carregando a nota");
    expect(await screen.findByText("Não achamos essa nota")).toBeInTheDocument();
  });

  it("erro do servidor oferece tentar de novo", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      [`GET /api/v1/notas/${ID_NOTA}/analise`]: erroDaApi(500, "ERRO_INTERNO", "Algo deu errado."),
      [`GET /api/v1/notas/${ID_NOTA}/dados`]: erroDaApi(500, "ERRO_INTERNO", "Algo deu errado."),
    });
    renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);
    expect(await screen.findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("mostra os dados da nota (emitente e classificação) sem CPF", async () => {
    simularApi(rotas(comItens([itemQueDiverge(1)])));
    renderizarComConsultas(<DetalheDaNota id={ID_NOTA} />);
    expect(await screen.findByText("Ponte Alta Distribuidora Ltda")).toBeInTheDocument();
    expect(screen.getByText("11.222.333/0001-81")).toBeInTheDocument();
    expect(screen.getByText(/NCM 7318.15.00/)).toBeInTheDocument();
  });
});
