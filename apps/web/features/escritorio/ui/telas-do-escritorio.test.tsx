// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { escritorioExemplo, euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { BoasVindas } from "./boas-vindas";
import { ConfiguracoesDoEscritorio } from "./configuracoes-do-escritorio";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

afterEach(() => vi.unstubAllGlobals());

describe("BoasVindas", () => {
  it("passa no axe e mostra as etapas", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ escritorio: null, papel: null }) } },
    });
    const { container } = renderizarComConsultas(<BoasVindas />);

    expect(await screen.findByRole("heading", { name: /Olá, Marina/ })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Etapas" })).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container, { paginaInteira: true })).toEqual([]);
  });
});

describe("ConfiguracoesDoEscritorio", () => {
  const dono = {
    "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
    "GET /api/v1/escritorio": { corpo: { dados: escritorioExemplo } },
    "GET /api/v1/exportacoes": { corpo: { dados: [] } },
  };

  it("mostra os dados, passa no axe e salva com PATCH", async () => {
    const { pedidos } = simularApi({
      ...dono,
      "PATCH /api/v1/escritorio": {
        corpo: { dados: { ...escritorioExemplo, corMarca: "#5B2A86" } },
      },
    });
    const usuario = userEvent.setup();
    const { container } = renderizarComConsultas(<ConfiguracoesDoEscritorio />);

    expect(await screen.findByLabelText("Razão social")).toHaveValue("Contábil Aurora Ltda");
    expect(screen.getByLabelText("CNPJ")).toHaveValue("98.765.432/0001-10");
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);

    await usuario.click(screen.getByRole("button", { name: "Roxo" }));
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText("Alterações salvas")).toBeInTheDocument();
    expect(pedidos.find((p) => p.metodo === "PATCH")?.corpo).toEqual({
      nome: "Contábil Aurora Ltda",
      nomeFantasia: "Contábil Aurora",
      emailContato: "atendimento@aurora.test",
      corMarca: "#5B2A86",
    });
  });

  it("e-mail inválido do servidor aparece no campo", async () => {
    simularApi({
      ...dono,
      "PATCH /api/v1/escritorio": erroDaApi(400, "VALIDACAO", "Confira.", [
        { campo: "emailContato", codigo: "invalid_format" },
      ]),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConfiguracoesDoEscritorio />);

    await screen.findByLabelText("Razão social");
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Esse e-mail não parece certo.")).toBeInTheDocument();
  });

  it("logo recusado pelo servidor aparece no campo do logo", async () => {
    simularApi({
      ...dono,
      "PATCH /api/v1/escritorio": { corpo: { dados: escritorioExemplo } },
      "PUT /api/v1/escritorio/logo": erroDaApi(400, "VALIDACAO", "Use um logo.", [
        { campo: "arquivo", codigo: "tipo_invalido" },
      ]),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConfiguracoesDoEscritorio />);

    await screen.findByLabelText("Razão social");
    await usuario.upload(
      screen.getByLabelText("Logo do escritório"),
      new File(["não é imagem"], "logo.png", { type: "image/png" }),
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText("Use uma imagem PNG, JPG ou SVG.")).toBeInTheDocument();
    expect(screen.queryByText("Alterações salvas")).not.toBeInTheDocument();
  });

  it("quem não é dono só lê: campos travados e sem botão de salvar", async () => {
    simularApi({
      ...dono,
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel: "analista" }) } },
    });
    renderizarComConsultas(<ConfiguracoesDoEscritorio />);

    expect(await screen.findByLabelText("Razão social")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Salvar" })).not.toBeInTheDocument();
  });

  it("a exportação de dados aparece só para o dono", async () => {
    simularApi(dono);
    const { unmount } = renderizarComConsultas(<ConfiguracoesDoEscritorio />);
    expect(
      await screen.findByRole("heading", { name: "Exportar dados do escritório" }),
    ).toBeInTheDocument();
    unmount();

    simularApi({
      ...dono,
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel: "analista" }) } },
    });
    renderizarComConsultas(<ConfiguracoesDoEscritorio />);
    await screen.findByLabelText("Razão social");
    expect(
      screen.queryByRole("heading", { name: "Exportar dados do escritório" }),
    ).not.toBeInTheDocument();
  });

  it("erro ao carregar mostra o estado de erro", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      "GET /api/v1/escritorio": erroDaApi(500, "ERRO_INTERNO", "Algo deu errado."),
    });
    renderizarComConsultas(<ConfiguracoesDoEscritorio />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Algo deu errado.");
  });
});
