// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { comPaginacao, erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { clienteExemplo, equipeExemplo, euExemplo } from "@/shared/testes/exemplos";
import {
  causaExemplo,
  placarExemplo,
  placarVazio,
  resumoDoClienteExemplo,
} from "@/shared/testes/exemplos-analise";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { TelaDoPainel } from "./tela-do-painel";

const navegar = vi.hoisted(() => ({ replace: vi.fn(), parametros: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => navegar,
  usePathname: () => "/painel",
  useSearchParams: () => new URLSearchParams(navegar.parametros),
}));

const AGORA = new Date("2026-11-25T15:00:00Z");
/** 04/12/2026: dentro do fechamento de novembro (spec 021). */
const NO_FECHAMENTO = new Date("2026-12-04T15:00:00Z");
const resumoCom = (geral: unknown) => ({ corpo: { dados: { competencia: "2026-11", geral } } });
const base = (geral = placarExemplo()) => ({
  "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
  "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } },
  "GET /api/v1/analise/resumo": resumoCom(geral),
  "GET /api/v1/causas": { corpo: comPaginacao([causaExemplo()]) },
  "GET /api/v1/clientes": { corpo: comPaginacao([clienteExemplo]) },
  "GET /api/v1/analise/clientes": {
    corpo: comPaginacao([
      resumoDoClienteExemplo(clienteExemplo.id, clienteExemplo.razaoSocial, placarExemplo()),
    ]),
  },
});

beforeEach(() => {
  navegar.parametros = "";
});
afterEach(() => vi.unstubAllGlobals());

describe("TelaDoPainel", () => {
  it("mostra os quatro números, a projeção parcial e passa no axe", async () => {
    simularApi(base());
    const { container } = renderizarComConsultas(<TelaDoPainel agora={AGORA} />);
    expect((await screen.findAllByText("83,3%")).length).toBeGreaterThan(0);
    expect(screen.getByText("R$ 1.234,56")).toBeInTheDocument();
    expect(
      screen.getByText(/Em 2027: R\$ 9\.007\.199\.254\.740\.993,00, simulado, projeção parcial/),
    ).toBeInTheDocument();
    expect(screen.getByText("3 bloqueiam · 10 corrigir · 7 revisar")).toBeInTheDocument();
    expect(
      await screen.findByRole("link", { name: /3 notas bloqueiam, em 1 cliente$/ }),
    ).toHaveAttribute("href", "/pendencias?severidade=bloqueia");
    expect(await screen.findByText("Clientes que pedem atenção")).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("com uma nota só, os avisos e a causa ficam no singular", async () => {
    simularApi({
      ...base(
        placarExemplo({
          porSeveridade: {
            bloqueia: { apontadas: 1, abertas: 1 },
            corrigir: { apontadas: 0, abertas: 0 },
            revisar: { apontadas: 0, abertas: 0 },
          },
          notasFaltando: 1,
          naoApuradas: 1,
        }),
      ),
      "GET /api/v1/causas": { corpo: comPaginacao([causaExemplo({ notasAbertas: 1 })]) },
    });
    renderizarComConsultas(<TelaDoPainel agora={AGORA} />);
    expect(
      await screen.findByRole("link", { name: /^1 nota bloqueia, em 1 cliente$/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "1 nota faltando" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "1 nota para conferir à mão" })).toBeInTheDocument();
    expect(await screen.findByText("1 ajuste resolve 1 nota")).toBeInTheDocument();
  });

  it("sem nota conferida: traço, frase, pendências 0 e nada verde; 2027 não calculado", async () => {
    simularApi(base(placarVazio()));
    renderizarComConsultas(<TelaDoPainel agora={AGORA} />);
    expect(
      await screen.findByText("Ainda não há notas conferidas em novembro de 2026"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
    expect(screen.queryByText("0%")).not.toBeInTheDocument();
    expect(screen.getByText("Em 2027: ainda não calculado")).toBeInTheDocument();
    expect(screen.queryByText(/R\$ 0,00, simulado/)).not.toBeInTheDocument();
  });

  it("semAnalise avisa e a consulta se repete", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { pedidos } = simularApi(base(placarExemplo({ semAnalise: 4 })));
      renderizarComConsultas(<TelaDoPainel agora={AGORA} />);
      expect(await screen.findByText(/4 notas esperam a conferência/)).toBeInTheDocument();
      const antes = pedidos.filter((p) => p.caminho.endsWith("/analise/resumo")).length;
      await vi.advanceTimersByTimeAsync(16_000);
      expect(pedidos.filter((p) => p.caminho.endsWith("/analise/resumo")).length).toBeGreaterThan(
        antes,
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("escritório sem cliente convida a cadastrar", async () => {
    simularApi({
      ...base(),
      "GET /api/v1/clientes": { corpo: comPaginacao([]) },
      "GET /api/v1/analise/clientes": { corpo: comPaginacao([]) },
    });
    renderizarComConsultas(<TelaDoPainel agora={AGORA} />);
    expect(await screen.findByText("Ainda não há clientes")).toBeInTheDocument();
  });

  it("um bloco que falha não derruba os outros e o orçamento de chamadas fica em 16", async () => {
    const { pedidos } = simularApi({
      ...base(),
      "GET /api/v1/causas": erroDaApi(500, "ERRO_INTERNO", "Falhou"),
    });
    renderizarComConsultas(<TelaDoPainel agora={AGORA} />);
    expect(await screen.findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    expect((await screen.findAllByText("83,3%")).length).toBeGreaterThan(0);
    expect(pedidos.filter((p) => p.metodo === "GET").length).toBeLessThanOrEqual(16);
  });

  it("no fechamento abre no mês anterior, com o selo e o link para o mês corrente", async () => {
    simularApi(base());
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDoPainel agora={NO_FECHAMENTO} />);
    expect(await screen.findByText("Fechamento de novembro")).toBeInTheDocument();
    expect(screen.getByLabelText("Período")).toHaveValue("2026-11");
    await usuario.click(screen.getByRole("button", { name: "Ver dezembro, em andamento" }));
    expect(navegar.replace).toHaveBeenCalledWith("/painel?competencia=2026-12", { scroll: false });
  });

  it("fora do fechamento, ou em outro mês pedido na URL, não há selo", async () => {
    simularApi(base());
    const { unmount } = renderizarComConsultas(<TelaDoPainel agora={AGORA} />);
    await screen.findAllByText("83,3%");
    expect(screen.getByLabelText("Período")).toHaveValue("2026-11");
    expect(screen.queryByText(/Fechamento de/)).not.toBeInTheDocument();
    unmount();

    navegar.parametros = "competencia=2026-10";
    renderizarComConsultas(<TelaDoPainel agora={NO_FECHAMENTO} />);
    await screen.findAllByText("83,3%");
    expect(screen.getByLabelText("Período")).toHaveValue("2026-10");
    expect(screen.queryByText(/Fechamento de/)).not.toBeInTheDocument();
  });

  it("a ponte de relatórios leva à competência da tela", async () => {
    simularApi(base());
    renderizarComConsultas(<TelaDoPainel agora={AGORA} />);
    await screen.findAllByText("83,3%");
    expect(screen.getByRole("link", { name: "Relatórios" }).getAttribute("href")).toMatch(
      /^\/relatorios\?competencia=\d{4}-\d{2}$/,
    );
  });
});
