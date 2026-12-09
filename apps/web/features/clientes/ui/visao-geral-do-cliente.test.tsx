// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { comPaginacao, erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { equipeExemplo, euExemplo } from "@/shared/testes/exemplos";
import {
  causaExemplo,
  ID_CLIENTE_A,
  placarVazio,
  resumoDoClienteExemplo,
  simplesExemplo,
} from "@/shared/testes/exemplos-analise";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { VisaoGeralDoCliente } from "./visao-geral-do-cliente";

afterEach(() => vi.unstubAllGlobals());

const rotas = (placar = resumoDoClienteExemplo(ID_CLIENTE_A, "Cliente Teste", placarVazio())) => ({
  "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
  "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } },
  [`GET /api/v1/clientes/${ID_CLIENTE_A}/placar`]: { corpo: { dados: placar } },
  "GET /api/v1/causas": { corpo: comPaginacao([causaExemplo()]) },
  "GET /api/v1/analise/faltando": { corpo: comPaginacao([]) },
  [`GET /api/v1/clientes/${ID_CLIENTE_A}/simples`]: { corpo: { dados: simplesExemplo } },
});

describe("VisaoGeralDoCliente", () => {
  it("sem nota conferida mostra traço e a frase, nunca 0%; avisa do Simples", async () => {
    simularApi(rotas());
    const { container } = renderizarComConsultas(
      <VisaoGeralDoCliente
        clienteId={ID_CLIENTE_A}
        regime="simples"
        competencia="2026-11"
        aoIrParaAba={() => undefined}
      />,
    );
    expect(
      await screen.findAllByText("Ainda não há notas conferidas em novembro de 2026"),
    ).not.toHaveLength(0);
    expect(screen.queryByText("0%")).not.toBeInTheDocument();
    expect(await screen.findByText(/Falta informar a atividade/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Informar" })).toBeInTheDocument();
    expect(await screen.findByText("CST incompatível com o regime")).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("um bloco que falha não derruba os outros", async () => {
    simularApi({
      ...rotas(),
      "GET /api/v1/causas": erroDaApi(500, "ERRO_INTERNO", "Falhou"),
    });
    renderizarComConsultas(
      <VisaoGeralDoCliente
        clienteId={ID_CLIENTE_A}
        regime="regular"
        competencia="2026-11"
        aoIrParaAba={() => undefined}
      />,
    );
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(await screen.findByText("Notas conferidas")).toBeInTheDocument();
  });
});
