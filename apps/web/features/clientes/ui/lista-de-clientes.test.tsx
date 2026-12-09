// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { comPaginacao, erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { clienteExemplo, equipeExemplo, euExemplo } from "@/shared/testes/exemplos";
import {
  placarExemplo,
  placarVazio,
  resumoDoClienteExemplo,
} from "@/shared/testes/exemplos-analise";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { ListaDeClientes } from "./lista-de-clientes";

const navegar = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), parametros: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => navegar,
  usePathname: () => "/clientes",
  useSearchParams: () => new URLSearchParams(navegar.parametros),
}));

const b = { ...clienteExemplo, id: "c-2", razaoSocial: "Padaria Sem Placar Ltda" };
const c = { ...clienteExemplo, id: "c-3", razaoSocial: "Mercado Sem Notas Ltda" };
const base = {
  "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
  "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } },
  "GET /api/v1/plano": { corpo: { dados: null } },
};
const rotasComDados = {
  ...base,
  "GET /api/v1/clientes": { corpo: comPaginacao([clienteExemplo, b, c]) },
  "GET /api/v1/analise/clientes": {
    corpo: comPaginacao([
      resumoDoClienteExemplo(clienteExemplo.id, clienteExemplo.razaoSocial, placarExemplo()),
      resumoDoClienteExemplo("c-3", c.razaoSocial, placarVazio()),
    ]),
  },
};

beforeEach(() => {
  navegar.parametros = "";
  navegar.replace.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("ListaDeClientes no fechamento (spec 021)", () => {
  const noFechamento = new Date("2026-12-04T15:00:00Z");

  it("abre no mês anterior, com o selo, e o link leva ao mês corrente", async () => {
    const { pedidos } = simularApi(rotasComDados);
    const usuario = userEvent.setup();
    renderizarComConsultas(<ListaDeClientes agora={noFechamento} />);
    expect(await screen.findByText("Fechamento de novembro")).toBeInTheDocument();
    expect(screen.getByLabelText("Período")).toHaveValue("2026-11");
    expect(
      pedidos.some(
        (p) =>
          p.caminho === "/api/v1/analise/clientes" && p.consulta.get("competencia") === "2026-11",
      ),
    ).toBe(true);
    await usuario.click(screen.getByRole("button", { name: "Ver dezembro, em andamento" }));
    expect(navegar.replace).toHaveBeenCalledWith("/clientes?competencia=2026-12", {
      scroll: false,
    });
  });

  it("o selo não encolhe ao lado do Buscar: guarda a largura e desce de linha quando não cabe", async () => {
    simularApi(rotasComDados);
    renderizarComConsultas(<ListaDeClientes agora={noFechamento} />);
    const selo = (await screen.findByText("Fechamento de novembro")).parentElement;
    expect(selo).toHaveClass("shrink-0", "max-w-full");
  });

  it("o mês da URL vence a regra, sem selo", async () => {
    navegar.parametros = "competencia=2026-12";
    simularApi(rotasComDados);
    renderizarComConsultas(<ListaDeClientes agora={noFechamento} />);
    expect(await screen.findByLabelText("Período")).toHaveValue("2026-12");
    expect(screen.queryByText(/Fechamento de/)).not.toBeInTheDocument();
  });
});

describe("ListaDeClientes (com placar)", () => {
  it("junta cadastro e placar, conta os chips e passa no axe", async () => {
    simularApi(rotasComDados);
    const { container } = renderizarComConsultas(<ListaDeClientes />);

    const linha = await screen.findByRole("link", { name: "Distribuidora Ponte Alta Ltda" });
    expect(linha).toHaveAttribute("href", "/clientes/c-1");
    expect(screen.getByText("83,3%")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Todos (3)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Com bloqueio (1)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sem notas no mês (1)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Conformes (0)" })).toBeInTheDocument();
    // Sem linha no placar: "sem dados", nunca conforme nem 0%.
    const sem = screen.getByRole("row", { name: /Padaria Sem Placar/ });
    expect(within(sem).getByText("Sem dados deste mês")).toBeInTheDocument();
    expect(within(sem).queryByText(/Conforme/)).not.toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("a busca fica em memória e nunca vai para a URL", async () => {
    simularApi(rotasComDados);
    const usuario = userEvent.setup();
    renderizarComConsultas(<ListaDeClientes />);
    await screen.findByRole("link", { name: "Distribuidora Ponte Alta Ltda" });

    await usuario.type(screen.getByLabelText("Buscar"), "padaria");
    expect(
      screen.queryByRole("link", { name: "Distribuidora Ponte Alta Ltda" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Padaria Sem Placar Ltda" })).toBeInTheDocument();
    expect(navegar.replace).not.toHaveBeenCalled();
  });

  it("o chip de situação muda a URL sem texto digitado", async () => {
    simularApi(rotasComDados);
    const usuario = userEvent.setup();
    renderizarComConsultas(<ListaDeClientes />);
    await screen.findByRole("link", { name: "Distribuidora Ponte Alta Ltda" });
    await usuario.click(screen.getByRole("button", { name: "Com bloqueio (1)" }));
    expect(navegar.replace).toHaveBeenCalledWith("/clientes?grupo=bloqueio", { scroll: false });
  });

  it("mostra o enquadramento na coluna e filtra por ele pela URL", async () => {
    const hibrido = {
      ...clienteExemplo,
      id: "c-4",
      razaoSocial: "Oficina Hibrida Ltda",
      regime: "simples" as const,
      enquadramento: "simples_hibrido" as const,
    };
    navegar.parametros = "enquadramento=simples_hibrido";
    simularApi({
      ...rotasComDados,
      "GET /api/v1/clientes": { corpo: comPaginacao([clienteExemplo, hibrido]) },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ListaDeClientes />);

    const linha = await screen.findByRole("row", { name: /Oficina Hibrida/ });
    expect(within(linha).getByText("Simples híbrido")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Distribuidora Ponte Alta Ltda" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Enquadramento" })).toBeInTheDocument();

    await usuario.selectOptions(screen.getByLabelText("Enquadramento"), "lucro_presumido");
    expect(navegar.replace).toHaveBeenCalledWith("/clientes?enquadramento=lucro_presumido", {
      scroll: false,
    });
  });

  it("filtro sem resultado oferece limpar", async () => {
    navegar.parametros = "grupo=conforme";
    simularApi(rotasComDados);
    renderizarComConsultas(<ListaDeClientes />);
    expect(await screen.findByText("Nenhum cliente com esses filtros")).toBeInTheDocument();
  });

  it("escritório sem cliente convida a cadastrar", async () => {
    simularApi({
      ...base,
      "GET /api/v1/clientes": { corpo: comPaginacao([]) },
      "GET /api/v1/analise/clientes": { corpo: comPaginacao([]) },
    });
    renderizarComConsultas(<ListaDeClientes />);
    expect(await screen.findByText("Nenhum cliente cadastrado ainda")).toBeInTheDocument();
  });

  it("passar de 500 clientes avisa em vez de esconder", async () => {
    simularApi({
      ...base,
      "GET /api/v1/clientes": { corpo: comPaginacao([clienteExemplo], 1, 100, 650) },
      "GET /api/v1/analise/clientes": { corpo: comPaginacao([], 1, 100, 0) },
    });
    renderizarComConsultas(<ListaDeClientes />);
    expect(await screen.findByText("Mostrando os 500 primeiros clientes.")).toBeInTheDocument();
  });

  it("erro tem nova tentativa", async () => {
    simularApi({ ...base, "GET /api/v1/clientes": erroDaApi(429, "LIMITE", "Limite.") });
    renderizarComConsultas(<ListaDeClientes />);
    expect(
      await screen.findByText("Muitas tentativas, tente de novo em instantes."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("leitura não vê Adicionar cliente", async () => {
    simularApi({
      ...rotasComDados,
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel: "leitura" }) } },
    });
    renderizarComConsultas(<ListaDeClientes />);
    await screen.findByRole("link", { name: "Distribuidora Ponte Alta Ltda" });
    expect(screen.queryByRole("link", { name: /Adicionar cliente/ })).not.toBeInTheDocument();
  });
});
