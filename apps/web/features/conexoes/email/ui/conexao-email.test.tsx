// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConfigEntrada } from "@/shared/contratos/v1-entrada";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { ConexaoEmail } from "./conexao-email";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

afterEach(() => vi.unstubAllGlobals());

const config = (extra: Partial<ConfigEntrada> = {}): ConfigEntrada => ({
  endereco: "aurora-k3f9@notas.conforma.test",
  apelido: "aurora-k3f9",
  emailLigado: true,
  retencaoDias: 90,
  diaPedido: 3,
  pedidoLigado: false,
  notasDoMesPeloEmail: 1214,
  ...extra,
});

const comoDono = (c: ConfigEntrada) => ({
  "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
  "GET /api/v1/entrada": { corpo: { dados: c } },
});

describe("ConexaoEmail", () => {
  it("mostra o endereço, as notas do mês e as opções, e passa no axe", async () => {
    simularApi(comoDono(config()));
    const { container } = renderizarComConsultas(<ConexaoEmail />);

    expect(await screen.findByText("aurora-k3f9@notas.conforma.test")).toBeInTheDocument();
    expect(screen.getByText("1.214 notas chegaram por e-mail neste mês.")).toBeInTheDocument();
    expect(screen.getByText("Ativo")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Guardar o XML por" })).toHaveValue("90");
    expect(screen.getByRole("link", { name: "Ver a quarentena" })).toHaveAttribute(
      "href",
      "/configuracoes/conexoes/quarentena",
    );
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("copia o endereço e avisa", async () => {
    simularApi(comoDono(config()));
    const escrever = vi.fn().mockResolvedValue(undefined);
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConexaoEmail />);
    // O user-event instala o seu próprio clipboard; o espião vai depois dele.
    vi.spyOn(navigator.clipboard, "writeText").mockImplementation(escrever);

    await usuario.click(await screen.findByRole("button", { name: "Copiar" }));
    expect(escrever).toHaveBeenCalledWith("aurora-k3f9@notas.conforma.test");
    expect(await screen.findByRole("button", { name: "Copiado" })).toBeInTheDocument();
  });

  it("o dono liga e desliga, muda a retenção e o pedido automático", async () => {
    const { pedidos } = simularApi({
      ...comoDono(config()),
      "PATCH /api/v1/entrada": { corpo: { dados: config() } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConexaoEmail />);

    await usuario.click(
      await screen.findByRole("checkbox", { name: "Receber notas por este endereço" }),
    );
    await usuario.selectOptions(screen.getByRole("combobox", { name: "Guardar o XML por" }), "60");
    await usuario.click(screen.getByRole("checkbox", { name: "Pedir as notas sozinho" }));

    await waitFor(() =>
      expect(pedidos.filter((p) => p.metodo === "PATCH").map((p) => p.corpo)).toEqual([
        { emailLigado: false },
        { retencaoDias: 60 },
        { pedidoLigado: true },
      ]),
    );
  });

  it("o dia do pedido só muda com o pedido ligado", async () => {
    const { pedidos } = simularApi({
      ...comoDono(config({ pedidoLigado: true })),
      "PATCH /api/v1/entrada": { corpo: { dados: config() } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConexaoEmail />);

    await usuario.selectOptions(await screen.findByRole("combobox", { name: "Dia do mês" }), "10");
    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === "PATCH")?.corpo).toEqual({ diaPedido: 10 }),
    );
  });

  it("trocar o apelido valida, pede confirmação e só então manda", async () => {
    const { pedidos } = simularApi({
      ...comoDono(config()),
      "POST /api/v1/entrada/apelido": {
        corpo: { dados: config({ endereco: "novo-x1y2@notas.conforma.test" }) },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConexaoEmail />);

    await usuario.click(await screen.findByRole("button", { name: "Trocar o endereço" }));
    await usuario.type(screen.getByLabelText("Novo apelido (opcional)"), "No");
    await usuario.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText(/Use de 3 a 41 letras minúsculas/)).toBeInTheDocument();

    await usuario.clear(screen.getByLabelText("Novo apelido (opcional)"));
    await usuario.type(screen.getByLabelText("Novo apelido (opcional)"), "novo");
    await usuario.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByText("Trocar o endereço agora?")).toBeInTheDocument();
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);

    await usuario.click(screen.getByRole("button", { name: "Sim, trocar" }));
    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({ base: "novo" }),
    );
    expect(await screen.findByRole("button", { name: "Trocar o endereço" })).toBeInTheDocument();
  });

  it("apelido em branco manda o corpo vazio", async () => {
    const { pedidos } = simularApi({
      ...comoDono(config()),
      "POST /api/v1/entrada/apelido": { corpo: { dados: config() } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConexaoEmail />);

    await usuario.click(await screen.findByRole("button", { name: "Trocar o endereço" }));
    await usuario.click(screen.getByRole("button", { name: "Continuar" }));
    await usuario.click(screen.getByRole("button", { name: "Sim, trocar" }));
    await waitFor(() => expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({}));
  });

  it("e-mail desligado avisa que o endereço recusa notas", async () => {
    simularApi(comoDono(config({ emailLigado: false, notasDoMesPeloEmail: 0 })));
    renderizarComConsultas(<ConexaoEmail />);
    expect(await screen.findByText("Desligado")).toBeInTheDocument();
    expect(screen.getByText(/o endereço não recebe notas/)).toBeInTheDocument();
    expect(screen.getByText("Nenhuma nota chegou por e-mail neste mês.")).toBeInTheDocument();
  });

  it("quem não é dono vê tudo, mas os controles ficam desabilitados", async () => {
    simularApi({
      ...comoDono(config()),
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel: "analista" }) } },
    });
    renderizarComConsultas(<ConexaoEmail />);

    expect(
      await screen.findByText("Só quem é dono do escritório muda estas opções."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Receber notas por este endereço" }),
    ).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Guardar o XML por" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Trocar o endereço" })).toBeDisabled();
  });

  it("mostra o erro da leitura e o erro ao salvar", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      "GET /api/v1/entrada": erroDaApi(500, "ERRO_INTERNO", "Algo deu errado."),
    });
    renderizarComConsultas(<ConexaoEmail />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Algo deu errado.");
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("erro ao salvar aparece sem esconder a tela", async () => {
    simularApi({
      ...comoDono(config()),
      "PATCH /api/v1/entrada": erroDaApi(403, "SEM_PERMISSAO", "Só o dono muda isto."),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConexaoEmail />);
    await usuario.click(
      await screen.findByRole("checkbox", { name: "Receber notas por este endereço" }),
    );
    expect(await screen.findByText("Só o dono muda isto.")).toBeInTheDocument();
    expect(screen.getByText("aurora-k3f9@notas.conforma.test")).toBeInTheDocument();
  });
});
