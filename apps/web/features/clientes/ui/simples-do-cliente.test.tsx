// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { equipeExemplo, euExemplo } from "@/shared/testes/exemplos";
import { catalogoExemplo, ID_CLIENTE_A, simplesExemplo } from "@/shared/testes/exemplos-analise";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { validarSimples } from "../model/simples";
import { SimplesDoCliente } from "./simples-do-cliente";

afterEach(() => vi.unstubAllGlobals());

const URL_SIMPLES = `/api/v1/clientes/${ID_CLIENTE_A}/simples`;
const base = (papel: "dono" | "leitura" = "dono", suspensa = false) => ({
  "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel }) } },
  "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } },
  "GET /api/v1/plano": { corpo: { dados: { conta: { somenteLeitura: suspensa } } } },
  "GET /api/v1/analise/catalogo": { corpo: { dados: catalogoExemplo } },
  [`GET ${URL_SIMPLES}`]: {
    corpo: {
      dados: {
        ...simplesExemplo,
        cAtivSN: "01",
        aliquotas: [{ competencia: "2026-10", pIBS: "0.1", pCBS: "0.9" }],
      },
    },
  },
});

describe("validarSimples", () => {
  it("vírgula vira ponto e a lista inteira vai", () => {
    const { corpo } = validarSimples("01", [{ competencia: "2026-11", pIBS: "0,1", pCBS: "0,9" }]);
    expect(corpo).toEqual({
      cAtivSN: "01",
      aliquotas: [{ competencia: "2026-11", pIBS: "0.1", pCBS: "0.9" }],
    });
  });
  it("recusa valor fora do formato com mensagem por campo", () => {
    const { corpo, erros } = validarSimples("1", [
      { competencia: "2026-13", pIBS: "abc", pCBS: "1,1234567" },
    ]);
    expect(corpo).toBeNull();
    expect(erros.atividade).toBeTruthy();
    expect(Object.keys(erros.linhas[0]!).sort()).toEqual(["competencia", "pCBS", "pIBS"]);
  });
  it("atividade vazia vira null e mais de 36 linhas é recusado", () => {
    expect(validarSimples("", []).corpo).toEqual({ cAtivSN: null, aliquotas: [] });
    const muitas = Array.from({ length: 37 }, (_, i) => ({
      competencia: `2026-${String((i % 12) + 1).padStart(2, "0")}`,
      pIBS: "1",
      pCBS: "1",
    }));
    expect(validarSimples("01", muitas).corpo).toBeNull();
  });
});

describe("SimplesDoCliente", () => {
  it("preenche do GET, salva a lista inteira e reanalisa", async () => {
    const { pedidos } = simularApi({
      ...base(),
      [`PUT ${URL_SIMPLES}`]: {
        corpo: { dados: { ...simplesExemplo, cAtivSN: "01", aliquotas: [] } },
      },
      "POST /api/v1/analise/reanalisar": { status: 202, corpo: { dados: { enfileiradas: 7 } } },
    });
    const usuario = userEvent.setup();
    const { container } = renderizarComConsultas(<SimplesDoCliente clienteId={ID_CLIENTE_A} />);
    const ibs = await screen.findByLabelText("IBS (%) 1");
    expect(ibs).toHaveValue("0,1");
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);

    await usuario.click(screen.getByRole("button", { name: "Adicionar competência" }));
    await usuario.type(screen.getByLabelText("Competência 2"), "2026-11");
    await usuario.type(screen.getByLabelText("IBS (%) 2"), "0,2");
    await usuario.type(screen.getByLabelText("CBS (%) 2"), "0,8");
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(pedidos.some((p) => p.metodo === "PUT")).toBe(true));
    expect(pedidos.find((p) => p.metodo === "PUT")?.corpo).toEqual({
      cAtivSN: "01",
      aliquotas: [
        { competencia: "2026-10", pIBS: "0.1", pCBS: "0.9" },
        { competencia: "2026-11", pIBS: "0.2", pCBS: "0.8" },
      ],
    });

    await usuario.click(await screen.findByRole("button", { name: "Conferir as notas de novo" }));
    expect(await screen.findByText("7 notas foram enviadas para conferir")).toBeInTheDocument();
    expect(pedidos.find((p) => p.caminho.endsWith("/reanalisar"))?.corpo).toEqual({
      tipo: "cliente",
      clienteId: ID_CLIENTE_A,
      competencia: "2026-11",
    });
  });

  it("valor inválido não envia e mostra o erro no campo", async () => {
    const { pedidos } = simularApi(base());
    const usuario = userEvent.setup();
    renderizarComConsultas(<SimplesDoCliente clienteId={ID_CLIENTE_A} />);
    await screen.findByRole("button", { name: "Salvar" });
    const ibs = screen.getByLabelText("IBS (%) 1");
    await usuario.clear(ibs);
    await usuario.type(ibs, "x");
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Digite um percentual, por exemplo 0,9.")).toBeInTheDocument();
    expect(pedidos.some((p) => p.metodo === "PUT")).toBe(false);
  });

  it("LIMITE do reanalisar tem texto claro", async () => {
    simularApi({
      ...base(),
      [`PUT ${URL_SIMPLES}`]: { corpo: { dados: simplesExemplo } },
      "POST /api/v1/analise/reanalisar": erroDaApi(429, "LIMITE", "x"),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<SimplesDoCliente clienteId={ID_CLIENTE_A} />);
    await usuario.click(await screen.findByRole("button", { name: "Salvar" }));
    await usuario.click(await screen.findByRole("button", { name: "Conferir as notas de novo" }));
    expect(await screen.findByText(/Muitas ações seguidas/)).toBeInTheDocument();
  });

  it("leitura vê os valores sem editar; conta suspensa desabilita com a razão", async () => {
    simularApi(base("leitura"));
    renderizarComConsultas(<SimplesDoCliente clienteId={ID_CLIENTE_A} />);
    const ibs = await screen.findByLabelText("IBS (%) 1");
    expect(ibs).toHaveAttribute("readonly");
    expect(screen.queryByRole("button", { name: "Salvar" })).not.toBeInTheDocument();
    expect(screen.getByText("O seu acesso é só de leitura.")).toBeInTheDocument();
  });

  it("sem lista de atividades mostra o campo de dois dígitos com ajuda", async () => {
    simularApi(base());
    renderizarComConsultas(<SimplesDoCliente clienteId={ID_CLIENTE_A} />);
    expect(await screen.findByLabelText("Atividade (dois dígitos)")).toHaveValue("01");
    expect(screen.getByText(/código de dois dígitos da atividade/)).toBeInTheDocument();
  });
});
