// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { ID_MARINA, ID_RAFAEL, equipeExemplo, euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { EquipeDoEscritorio } from "./equipe-do-escritorio";

const navegar = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navegar }));

afterEach(() => vi.unstubAllGlobals());

const comoDono = {
  "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
  "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } },
};

describe("EquipeDoEscritorio", () => {
  it("o dono vê membros, convites e as ações, sem violações", async () => {
    simularApi(comoDono);
    const { container } = renderizarComConsultas(<EquipeDoEscritorio />);

    expect(await screen.findByText("2 pessoas no escritório")).toBeInTheDocument();
    expect(screen.getByText("01/10/2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Convidar pessoa" })).toBeInTheDocument();
    expect(screen.getByText("nova.pessoa@aurora.test")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reenviar convite para nova.pessoa@aurora.test" }),
    ).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("analista não vê nenhum botão de equipe", async () => {
    simularApi({
      ...comoDono,
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel: "analista" }) } },
    });
    renderizarComConsultas(<EquipeDoEscritorio />);

    await screen.findByText("2 pessoas no escritório");
    expect(screen.queryByRole("button", { name: "Convidar pessoa" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remover/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("mudar o papel manda o PATCH e mostra o resultado", async () => {
    const { pedidos } = simularApi({
      ...comoDono,
      [`PATCH /api/v1/equipe/${ID_RAFAEL}`]: { status: 204 },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<EquipeDoEscritorio />);

    await screen.findByText("2 pessoas no escritório");
    await usuario.selectOptions(screen.getByLabelText("Acesso de Rafael Costa"), "leitura");

    expect(await screen.findByText("Acesso de Rafael Costa alterado.")).toBeInTheDocument();
    expect(pedidos.find((p) => p.metodo === "PATCH")?.corpo).toEqual({ papel: "leitura" });
  });

  it("não deixa o escritório sem dono: o erro do servidor aparece", async () => {
    simularApi({
      ...comoDono,
      [`PATCH /api/v1/equipe/${ID_MARINA}`]: erroDaApi(
        422,
        "REGRA_DE_NEGOCIO",
        "O escritório precisa ter pelo menos um dono.",
      ),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<EquipeDoEscritorio />);

    await screen.findByText("2 pessoas no escritório");
    await usuario.selectOptions(screen.getByLabelText("Acesso de Marina Alves"), "leitura");

    expect(
      await screen.findByText("O escritório precisa ter pelo menos um dono."),
    ).toBeInTheDocument();
  });

  it("remover pede confirmação antes de chamar a API", async () => {
    const { pedidos } = simularApi({
      ...comoDono,
      [`DELETE /api/v1/equipe/${ID_RAFAEL}`]: { status: 204 },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<EquipeDoEscritorio />);

    await screen.findByText("2 pessoas no escritório");
    await usuario.click(screen.getByRole("button", { name: "Remover Rafael Costa da equipe" }));
    expect(pedidos.some((p) => p.metodo === "DELETE")).toBe(false);
    await usuario.click(screen.getByRole("button", { name: "Sim, remover" }));

    await waitFor(() => expect(pedidos.some((p) => p.metodo === "DELETE")).toBe(true));
  });

  it("convidar manda e-mail e papel e mostra o aviso de sucesso", async () => {
    const { pedidos } = simularApi({
      ...comoDono,
      "POST /api/v1/convites": {
        status: 201,
        corpo: { dados: { ...equipeExemplo.convites[0], email: "novo@aurora.test" } },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<EquipeDoEscritorio />);

    await screen.findByText("2 pessoas no escritório");
    await usuario.click(screen.getByRole("button", { name: "Convidar pessoa" }));
    await usuario.type(screen.getByLabelText("E-mail da pessoa"), "Novo@Aurora.test");
    await usuario.click(screen.getByRole("button", { name: "Enviar convite" }));

    expect(await screen.findByText("Convite enviado para novo@aurora.test.")).toBeInTheDocument();
    expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({
      email: "novo@aurora.test",
      papel: "analista",
    });
  });

  it("no ambiente de teste, o link do convite aparece para copiar quando o e-mail não sai", async () => {
    const link = "http://localhost:3000/convite?token=token-de-teste-123456789";
    simularApi({
      ...comoDono,
      "POST /api/v1/convites": {
        status: 201,
        corpo: {
          dados: {
            ...equipeExemplo.convites[0],
            email: "lia@aurora.test",
            link,
            emailEnviado: false,
          },
        },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<EquipeDoEscritorio />);

    await screen.findByText("2 pessoas no escritório");
    await usuario.click(screen.getByRole("button", { name: "Convidar pessoa" }));
    await usuario.type(screen.getByLabelText("E-mail da pessoa"), "lia@aurora.test");
    await usuario.click(screen.getByRole("button", { name: "Enviar convite" }));

    const painel = await screen.findByRole("region", { name: "Convite para copiar" });
    expect(painel).toHaveTextContent("O e-mail para lia@aurora.test não saiu");
    expect(screen.getByRole("textbox", { name: "Link do convite" })).toHaveValue(link);
    await usuario.click(screen.getByRole("button", { name: "Copiar link" }));
    expect(await navigator.clipboard.readText()).toBe(link);
    expect(await screen.findByRole("button", { name: "Link copiado" })).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("region", { name: "Convite para copiar" })).not.toBeInTheDocument();
  });

  it("reenviar no ambiente de teste também mostra o link novo", async () => {
    const convite = equipeExemplo.convites[0]!;
    const link = "http://localhost:3000/convite?token=token-novo-123456789";
    simularApi({
      ...comoDono,
      [`POST /api/v1/convites/${convite.id}/reenviar`]: {
        status: 202,
        corpo: { dados: { ...convite, link, emailEnviado: true } },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<EquipeDoEscritorio />);
    await usuario.click(
      await screen.findByRole("button", { name: `Reenviar convite para ${convite.email}` }),
    );
    const painel = await screen.findByRole("region", { name: "Convite para copiar" });
    expect(painel).toHaveTextContent(`Convite enviado para ${convite.email}.`);
    expect(screen.getByRole("textbox", { name: "Link do convite" })).toHaveValue(link);
  });

  it("erro ao carregar a equipe mostra o estado de erro", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      "GET /api/v1/equipe": erroDaApi(500, "ERRO_INTERNO", "Algo deu errado."),
    });
    renderizarComConsultas(<EquipeDoEscritorio />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Algo deu errado.");
  });
});
