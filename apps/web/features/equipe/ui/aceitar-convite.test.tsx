// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { AceitarConvite } from "./aceitar-convite";

const navegar = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navegar }));

beforeEach(() => {
  navegar.push.mockReset();
  navegar.replace.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

const TOKEN = "t".repeat(30);
const conviteAberto = (temConta = false) => ({
  corpo: {
    dados: {
      escritorioNome: "Contábil Aurora",
      email: "nova.pessoa@aurora.test",
      papel: "analista",
      expiraEm: "2026-12-01T15:00:00.000Z",
      temConta,
    },
  },
});
const semSessao = erroDaApi(401, "SEM_SESSAO", "Entre para continuar.");

describe("AceitarConvite", () => {
  it("quem ainda não tem conta cria o acesso ali mesmo, com o e-mail do convite, e vai para o painel", async () => {
    const { pedidos } = simularApi({
      "GET /api/v1/eu": semSessao,
      "POST /api/v1/publico/convites/consultar": conviteAberto(),
      "POST /api/v1/publico/convites/conta": {
        status: 201,
        corpo: { dados: euExemplo({ papel: "analista" }) },
      },
    });
    const usuario = userEvent.setup();
    const { container } = renderizarComConsultas(<AceitarConvite token={TOKEN} />);

    expect(await screen.findByText("Contábil Aurora")).toBeInTheDocument();
    expect(screen.getByText(/papel de Analista/)).toBeInTheDocument();
    expect(screen.getByText(/01\/12\/2026/)).toBeInTheDocument();
    const email = screen.getByLabelText("E-mail");
    expect(email).toHaveValue("nova.pessoa@aurora.test");
    expect(email).toHaveAttribute("readonly");
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);

    await usuario.type(screen.getByLabelText("Seu nome"), "Pessoa Nova");
    await usuario.type(screen.getByLabelText("Senha"), "uma-senha-longa-1");
    await usuario.click(screen.getByRole("button", { name: "Criar acesso e entrar" }));

    await waitFor(() => expect(navegar.replace).toHaveBeenCalledWith("/painel"));
    expect(pedidos.find((p) => p.caminho === "/api/v1/publico/convites/consultar")?.corpo).toEqual({
      token: TOKEN,
    });
    expect(pedidos.find((p) => p.caminho === "/api/v1/publico/convites/conta")?.corpo).toEqual({
      token: TOKEN,
      nome: "Pessoa Nova",
      senha: "uma-senha-longa-1",
    });
  });

  it("senha curta fica no campo, sem chamar o servidor", async () => {
    const { pedidos } = simularApi({
      "GET /api/v1/eu": semSessao,
      "POST /api/v1/publico/convites/consultar": conviteAberto(),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<AceitarConvite token={TOKEN} />);

    await usuario.type(await screen.findByLabelText("Seu nome"), "Pessoa Nova");
    await usuario.type(screen.getByLabelText("Senha"), "curta");
    await usuario.click(screen.getByRole("button", { name: "Criar acesso e entrar" }));

    expect(await screen.findByLabelText("Senha")).toHaveAttribute("aria-invalid", "true");
    expect(pedidos.some((p) => p.caminho === "/api/v1/publico/convites/conta")).toBe(false);
  });

  it("quem já tem conta com o e-mail do convite entra e volta para o convite", async () => {
    simularApi({
      "GET /api/v1/eu": semSessao,
      "POST /api/v1/publico/convites/consultar": conviteAberto(true),
    });
    renderizarComConsultas(<AceitarConvite token="abc-convite-com-conta-xyz" />);

    const entrar = await screen.findByRole("link", { name: "Entrar" });
    expect(entrar).toHaveAttribute(
      "href",
      "/entrar?proximo=%2Fconvite%3Ftoken%3Dabc-convite-com-conta-xyz",
    );
    expect(screen.getByText(/Já existe uma conta com/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Seu nome")).not.toBeInTheDocument();
  });

  it("com a sessão do e-mail do convite, aceita e vai para o painel", async () => {
    const { pedidos } = simularApi({
      "GET /api/v1/eu": {
        corpo: {
          dados: euExemplo({
            usuario: { id: "u-1", nome: "Pessoa", email: "nova.pessoa@aurora.test" },
            escritorio: null,
            papel: null,
          }),
        },
      },
      "POST /api/v1/publico/convites/consultar": conviteAberto(true),
      "POST /api/v1/convites/aceitar": { corpo: { dados: euExemplo() } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<AceitarConvite token={TOKEN} />);

    await usuario.click(await screen.findByRole("button", { name: "Aceitar o convite" }));

    await waitFor(() => expect(navegar.replace).toHaveBeenCalledWith("/painel"));
    expect(pedidos.find((p) => p.caminho === "/api/v1/convites/aceitar")?.corpo).toEqual({
      token: TOKEN,
    });
  });

  it("com a sessão de outro e-mail, explica e oferece sair", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      "POST /api/v1/publico/convites/consultar": conviteAberto(),
    });
    renderizarComConsultas(<AceitarConvite token={TOKEN} />);

    expect(await screen.findByText(/Este convite é para/)).toBeInTheDocument();
    expect(screen.getByText("marina@aurora.test")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sair desta conta" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aceitar o convite" })).not.toBeInTheDocument();
  });

  it("convite usado, vencido ou cancelado mostra a mensagem do servidor e nada para preencher", async () => {
    simularApi({
      "GET /api/v1/eu": semSessao,
      "POST /api/v1/publico/convites/consultar": erroDaApi(
        422,
        "REGRA_DE_NEGOCIO",
        "Este convite não vale mais.",
      ),
    });
    renderizarComConsultas(<AceitarConvite token={TOKEN} />);

    expect(await screen.findByText("Este convite não vale mais.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Seu nome")).not.toBeInTheDocument();
  });

  it("link sem token avisa que está incompleto", () => {
    simularApi({});
    renderizarComConsultas(<AceitarConvite />);
    expect(screen.getByText("O link do convite está incompleto")).toBeInTheDocument();
  });
});
