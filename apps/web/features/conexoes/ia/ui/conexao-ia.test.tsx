// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConfigIa } from "@/shared/contratos/v1-ia";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { ConexaoIa } from "./conexao-ia";

afterEach(() => vi.unstubAllGlobals());

const config = (extra: Partial<ConfigIa> = {}): ConfigIa => ({
  ligada: true,
  tom: "proximo",
  modelo: "gpt-5.4-mini",
  teto: 2000,
  usadoNoMes: 500,
  ...extra,
});

const comoDono = (c: ConfigIa) => ({
  "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
  "GET /api/v1/ia": { corpo: { dados: c } },
});

describe("ConexaoIa", () => {
  it("mostra o estado, o uso do mês e o que vai e não vai para a IA, e passa no axe", async () => {
    simularApi(comoDono(config()));
    const { container } = renderizarComConsultas(<ConexaoIa />);

    expect(await screen.findByText("500 de 2.000 textos")).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Usar a IA para redigir os textos" }),
    ).toBeChecked();
    expect(screen.getByRole("combobox", { name: "Tom dos textos" })).toHaveValue("proximo");
    expect(screen.getByText("Modelo em uso: gpt-5.4-mini")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "A IA nunca recebe" })).toBeInTheDocument();
    expect(screen.getByText("CPF, CNPJ, e-mail e telefone.")).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("o dono desliga a IA e muda o tom", async () => {
    const { pedidos } = simularApi({
      ...comoDono(config()),
      "PATCH /api/v1/ia": { corpo: { dados: config({ ligada: false }) } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConexaoIa />);

    await usuario.click(
      await screen.findByRole("checkbox", { name: "Usar a IA para redigir os textos" }),
    );
    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === "PATCH")?.corpo).toEqual({ ligada: false }),
    );

    await usuario.selectOptions(screen.getByRole("combobox", { name: "Tom dos textos" }), "formal");
    await waitFor(() =>
      expect(pedidos.filter((p) => p.metodo === "PATCH").at(-1)?.corpo).toEqual({ tom: "formal" }),
    );
  });

  it("avisa quando a IA está desligada", async () => {
    simularApi(comoDono(config({ ligada: false })));
    renderizarComConsultas(<ConexaoIa />);
    expect(await screen.findByText(/todo texto sai no texto padrão/)).toBeInTheDocument();
  });

  it("avisa quando o teto do mês foi atingido", async () => {
    simularApi(comoDono(config({ usadoNoMes: 2000 })));
    renderizarComConsultas(<ConexaoIa />);
    expect(await screen.findByText("O teto do mês foi atingido")).toBeInTheDocument();
  });

  it("quem não é dono só vê: os controles ficam desabilitados", async () => {
    simularApi({
      ...comoDono(config()),
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel: "analista" }) } },
    });
    renderizarComConsultas(<ConexaoIa />);
    expect(
      await screen.findByText("Só quem é dono do escritório muda estas opções."),
    ).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Usar a IA/ })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Tom dos textos" })).toBeDisabled();
  });

  it("mostra o erro e deixa tentar de novo", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      "GET /api/v1/ia": erroDaApi(500, "ERRO_INTERNO", "Algo deu errado."),
    });
    renderizarComConsultas(<ConexaoIa />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Algo deu errado.");
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });
});
