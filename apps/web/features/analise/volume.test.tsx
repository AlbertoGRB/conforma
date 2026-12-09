// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ListaDeClientes } from "@/features/clientes/ui/lista-de-clientes";
import { TelaDePendencias } from "@/features/pendencias/ui/tela-de-pendencias";
import { TelaDoPainel } from "@/features/painel/ui/tela-do-painel";
import { comPaginacao, simularApi } from "@/shared/testes/api-simulada";
import { clienteExemplo, equipeExemplo, euExemplo } from "@/shared/testes/exemplos";
import {
  catalogoExemplo,
  causaExemplo,
  ID_CAUSA,
  pendenciaExemplo,
  placarExemplo,
  resumoDoClienteExemplo,
} from "@/shared/testes/exemplos-analise";
import { renderizarComConsultas } from "@/shared/testes/renderizar";

const navegar = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), parametros: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => navegar,
  usePathname: () => "/x",
  useSearchParams: () => new URLSearchParams(navegar.parametros),
}));
afterEach(() => vi.unstubAllGlobals());

// 150 clientes fictícios (o maior plano), cada um com um placar; 12 meses pedem o mesmo resumo.
const clientes = Array.from({ length: 150 }, (_, i) => ({
  ...clienteExemplo,
  id: `c-${i}`,
  cnpj: clienteExemplo.cnpj,
  razaoSocial: `Empresa Fictícia ${String(i).padStart(3, "0")} Ltda`,
}));
const placares = clientes.map((c, i) =>
  resumoDoClienteExemplo(
    c.id,
    c.razaoSocial,
    placarExemplo({ abertas: i % 7, notasConferidas: 1000 + i, conformidadeBp: 5000 + i * 30 }),
  ),
);
const paginar = <T,>(todos: T[], pagina: number, por: number) =>
  comPaginacao(todos.slice((pagina - 1) * por, pagina * por), pagina, por, todos.length);
const paginaDe = (consulta: URLSearchParams) => Number(consulta.get("pagina") ?? 1);

const base = {
  "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
  "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } },
  "GET /api/v1/plano": { corpo: { dados: { conta: { somenteLeitura: false } } } },
  "GET /api/v1/analise/catalogo": { corpo: { dados: catalogoExemplo } },
  "GET /api/v1/analise/resumo": {
    corpo: { dados: { competencia: null, geral: placarExemplo({ notasConferidas: 150000 }) } },
  },
};

describe("volume", () => {
  it("150 clientes: a lista mostra 20 por vez, sem travar, e a carteira vem em 2 páginas", async () => {
    const { pedidos } = simularApi({
      ...base,
      "GET /api/v1/clientes": (p) => ({ corpo: paginar(clientes, paginaDe(p.consulta), 100) }),
      "GET /api/v1/analise/clientes": (p) => ({
        corpo: paginar(placares, paginaDe(p.consulta), 100),
      }),
    });
    const t0 = performance.now();
    renderizarComConsultas(<ListaDeClientes />);
    await screen.findByRole("link", { name: "Empresa Fictícia 000 Ltda" });
    const linhas = within(screen.getByRole("table")).getAllByRole("row");
    expect(linhas).toHaveLength(21); // cabeçalho + 20
    expect(screen.getByText(/1 a 20 de 150 · página 1 de 8/)).toBeInTheDocument();
    expect(performance.now() - t0).toBeLessThan(5000);
    expect(pedidos.filter((p) => p.caminho === "/api/v1/clientes")).toHaveLength(2);
    expect(pedidos.filter((p) => p.metodo === "GET").length).toBeLessThanOrEqual(8);

    await userEvent.setup().click(screen.getByRole("button", { name: "Próxima" }));
    expect(navegar.replace).toHaveBeenCalledWith("/x?pagina=2", { scroll: false });
  });

  it("painel com 150 clientes e 12 meses de dados fica dentro do orçamento de 16 chamadas", async () => {
    const { pedidos } = simularApi({
      ...base,
      "GET /api/v1/clientes": (p) => ({ corpo: paginar(clientes, paginaDe(p.consulta), 100) }),
      "GET /api/v1/analise/clientes": (p) => ({
        corpo: paginar(placares, paginaDe(p.consulta), 100),
      }),
      "GET /api/v1/causas": { corpo: comPaginacao([causaExemplo()]) },
    });
    renderizarComConsultas(<TelaDoPainel agora={new Date("2026-11-25T15:00:00Z")} />);
    await screen.findByText("Clientes que pedem atenção");
    await screen.findAllByRole("link", { name: /Empresa Fictícia/ });
    // Só os 5 que mais pedem atenção aparecem.
    expect(screen.getAllByRole("link", { name: /Empresa Fictícia/ })).toHaveLength(5);
    expect(pedidos.filter((p) => p.metodo === "GET").length).toBeLessThanOrEqual(16);
  });

  it("causa com 2.000 pendências: a expansão pede 20 por vez", async () => {
    const todas = Array.from({ length: 2000 }, (_, i) =>
      pendenciaExemplo({
        id: `p-${i}`,
        nota: { ...pendenciaExemplo().nota, numero: String(10000 + i) },
      }),
    );
    const { simulado } = simularApi({
      ...base,
      "GET /api/v1/causas": {
        corpo: comPaginacao([causaExemplo({ notasAbertas: 2000, pendenciasAbertas: 2000 })]),
      },
      [`GET /api/v1/causas/${ID_CAUSA}/pendencias`]: (p) => ({
        corpo: paginar(todas, paginaDe(p.consulta), 20),
      }),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDePendencias />);
    await screen.findByRole("list", { name: "Causas abertas" });
    await usuario.click(screen.getByRole("button", { name: "Ver as notas" }));
    const lista = await screen.findByRole("list", { name: "Notas da causa" });
    expect(within(lista).getAllByRole("listitem")).toHaveLength(20);
    expect(screen.getByText(/1 a 20 de 2000 · página 1 de 100/)).toBeInTheDocument();
    const chamada = simulado.mock.calls
      .map((c) => String(c[0]))
      .find((u) => u.includes("/pendencias"))!;
    expect(new URL(chamada, "http://x").searchParams.get("porPagina")).toBe("20");
  });
});
