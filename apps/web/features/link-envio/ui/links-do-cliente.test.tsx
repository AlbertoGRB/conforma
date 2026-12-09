// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LinkEnvio } from "@/shared/contratos/v1-entrada";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { LinksDoCliente } from "./links-do-cliente";

afterEach(() => vi.unstubAllGlobals());

const link = (extra: Partial<LinkEnvio>): LinkEnvio => ({
  id: "k-1",
  clienteId: "c-1",
  situacao: "ativo",
  expiraEm: "2026-12-04T12:00:00.000Z",
  criadoEm: "2026-11-24T12:00:00.000Z",
  ...extra,
});

const ROTA = "/api/v1/clientes/c-1/links-envio";
const URL_DO_LINK = "https://conforma.test/enviar/abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOP";

describe("LinksDoCliente", () => {
  it("lista os links com a situação de cada um, e passa no axe", async () => {
    simularApi({
      [`GET ${ROTA}`]: {
        corpo: {
          dados: [
            link({ id: "k-1" }),
            link({ id: "k-2", situacao: "vencido", expiraEm: "2026-11-01T12:00:00.000Z" }),
            link({ id: "k-3", situacao: "revogado" }),
          ],
        },
      },
    });
    const { container } = renderizarComConsultas(<LinksDoCliente clienteId="c-1" podeEditar />);

    expect(await screen.findByText("Ativo")).toBeInTheDocument();
    expect(screen.getByText("Vencido")).toBeInTheDocument();
    expect(screen.getByText("Revogado")).toBeInTheDocument();
    expect(screen.getAllByText("Vale até 04/12/2026")).toHaveLength(2);
    expect(screen.getByText("Venceu em 01/11/2026")).toBeInTheDocument();
    // Só o link ativo pode ser revogado.
    expect(screen.getAllByRole("button", { name: "Revogar" })).toHaveLength(1);
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("cria com a validade escolhida e mostra o endereço só na criação", async () => {
    const { pedidos } = simularApi({
      [`GET ${ROTA}`]: { corpo: { dados: [] } },
      [`POST ${ROTA}`]: {
        status: 201,
        corpo: { dados: { link: link({ id: "k-9" }), url: URL_DO_LINK } },
      },
    });
    const usuario = userEvent.setup();
    const { container } = renderizarComConsultas(<LinksDoCliente clienteId="c-1" podeEditar />);

    expect(await screen.findByText("Este cliente ainda não tem link de envio")).toBeInTheDocument();
    await usuario.selectOptions(screen.getByRole("combobox", { name: "O link vale por" }), "30");
    await usuario.click(screen.getByRole("button", { name: "Criar link" }));

    expect(await screen.findByText("Link criado. Copie agora.")).toBeInTheDocument();
    expect(screen.getByLabelText("Endereço do link")).toHaveValue(URL_DO_LINK);
    expect(screen.getByText(/aparece só desta vez/)).toBeInTheDocument();
    expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({ validadeDias: 30 });
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);

    await usuario.click(screen.getByRole("button", { name: "Já copiei" }));
    expect(screen.queryByLabelText("Endereço do link")).not.toBeInTheDocument();
  });

  it("copia o endereço do link novo", async () => {
    simularApi({
      [`GET ${ROTA}`]: { corpo: { dados: [] } },
      [`POST ${ROTA}`]: {
        status: 201,
        corpo: { dados: { link: link({ id: "k-9" }), url: URL_DO_LINK } },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<LinksDoCliente clienteId="c-1" podeEditar />);
    const escrever = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(navigator.clipboard, "writeText").mockImplementation(escrever);

    await usuario.click(await screen.findByRole("button", { name: "Criar link" }));
    await usuario.click(await screen.findByRole("button", { name: "Copiar" }));
    expect(escrever).toHaveBeenCalledWith(URL_DO_LINK);
    expect(await screen.findByRole("button", { name: "Copiado" })).toBeInTheDocument();
  });

  it("revoga só depois de confirmar", async () => {
    const { pedidos } = simularApi({
      [`GET ${ROTA}`]: { corpo: { dados: [link({})] } },
      "DELETE /api/v1/links-envio/k-1": { status: 204 },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<LinksDoCliente clienteId="c-1" podeEditar />);

    await usuario.click(await screen.findByRole("button", { name: "Revogar" }));
    expect(pedidos.some((p) => p.metodo === "DELETE")).toBe(false);
    expect(screen.getByText(/O cliente não consegue mais enviar por ele/)).toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Sim, revogar" }));
    await waitFor(() => expect(pedidos.some((p) => p.metodo === "DELETE")).toBe(true));
  });

  it("quem só lê vê os links sem criar nem revogar", async () => {
    simularApi({ [`GET ${ROTA}`]: { corpo: { dados: [link({})] } } });
    renderizarComConsultas(<LinksDoCliente clienteId="c-1" podeEditar={false} />);

    await screen.findByText("Ativo");
    expect(screen.getByText(/acesso só de leitura/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Criar link" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Revogar" })).not.toBeInTheDocument();
  });

  it("erro na lista e erro ao criar aparecem na tela", async () => {
    simularApi({
      [`GET ${ROTA}`]: erroDaApi(500, "ERRO_INTERNO", "Algo deu errado."),
    });
    const erro = renderizarComConsultas(<LinksDoCliente clienteId="c-1" podeEditar />);
    expect(await screen.findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    erro.unmount();

    simularApi({
      [`GET ${ROTA}`]: { corpo: { dados: [] } },
      [`POST ${ROTA}`]: erroDaApi(429, "LIMITE", "Limite."),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<LinksDoCliente clienteId="c-1" podeEditar />);
    await usuario.click(await screen.findByRole("button", { name: "Criar link" }));
    const alerta = await screen.findByRole("alert");
    expect(
      within(alerta).getByText("Muitas tentativas, tente de novo em instantes."),
    ).toBeInTheDocument();
  });
});
