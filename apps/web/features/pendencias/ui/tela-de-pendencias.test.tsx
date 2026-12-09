// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { comPaginacao, erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { equipeExemplo, euExemplo } from "@/shared/testes/exemplos";
import {
  catalogoExemplo,
  causaExemplo,
  faltandoExemplo,
  ID_CAUSA,
  notaAnalisadaExemplo,
  pendenciaExemplo,
  placarExemplo,
} from "@/shared/testes/exemplos-analise";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { TelaDePendencias } from "./tela-de-pendencias";

const navegar = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), parametros: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => navegar,
  usePathname: () => "/pendencias",
  useSearchParams: () => new URLSearchParams(navegar.parametros),
}));

const OUTRA = "11111111-1111-4111-8111-111111111199";
const conta = (somenteLeitura: boolean) => ({
  corpo: { dados: { conta: { somenteLeitura, situacao: "ativa" } } },
});
const base = (papel: "dono" | "analista" | "leitura" = "dono", suspensa = false) => ({
  "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel }) } },
  "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } },
  "GET /api/v1/plano": conta(suspensa),
  "GET /api/v1/analise/resumo": {
    corpo: { dados: { competencia: null, geral: placarExemplo() } },
  },
  "GET /api/v1/analise/catalogo": { corpo: { dados: catalogoExemplo } },
  "GET /api/v1/causas": {
    corpo: comPaginacao([causaExemplo(), causaExemplo({ id: OUTRA, clienteNome: "Outra Ltda" })]),
  },
});

beforeEach(() => {
  navegar.parametros = "";
  navegar.replace.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("Pendências: leitura", () => {
  it("lista as causas com o texto da gravidade e passa no axe", async () => {
    const { simulado } = simularApi(base());
    const { container } = renderizarComConsultas(<TelaDePendencias />);
    const lista = await screen.findByRole("list", { name: "Causas abertas" });
    expect(within(lista).getAllByText("CST incompatível com o regime")).toHaveLength(2);
    expect(within(lista).getAllByText("Corrigir")[0]).toBeInTheDocument();
    expect(within(lista).getAllByText(/1 ajuste resolve 6 notas/)).toHaveLength(2);
    expect(simulado).toHaveBeenCalledWith(
      expect.stringContaining(
        "/api/v1/causas?situacao=aberta&ordem=severidade&pagina=1&porPagina=20",
      ),
      expect.anything(),
    );
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("filtro vira o parâmetro da 004 e 'só as minhas' manda responsavelId=eu", async () => {
    navegar.parametros = "severidade=bloqueia&responsavel=eu&codigo=base_diferente";
    const { simulado } = simularApi(base());
    renderizarComConsultas(<TelaDePendencias />);
    await screen.findByRole("list", { name: "Causas abertas" });
    const chamadas = simulado.mock.calls.map((c) => String(c[0]));
    const url = chamadas.find((u) => u.startsWith("/api/v1/causas"))!;
    const p = new URL(url, "http://x").searchParams;
    expect(p.get("severidade")).toBe("bloqueia");
    expect(p.get("responsavelId")).toBe("eu");
    expect(p.get("codigo")).toBe("base_diferente");
  });

  it("sem causa e sem nota conferida nunca diz 'tudo certo'", async () => {
    simularApi({
      ...base(),
      "GET /api/v1/causas": { corpo: comPaginacao([]) },
      "GET /api/v1/analise/resumo": {
        corpo: {
          dados: {
            competencia: null,
            geral: placarExemplo({ notasConferidas: 0, abertas: 0, naoApuradas: 0, semAnalise: 0 }),
          },
        },
      },
    });
    renderizarComConsultas(<TelaDePendencias />);
    expect(await screen.findByText("Ainda não há nada conferido.")).toBeInTheDocument();
  });

  it("sem causa mas com nota para conferir muda a frase", async () => {
    simularApi({
      ...base(),
      "GET /api/v1/causas": { corpo: comPaginacao([]) },
      "GET /api/v1/analise/resumo": {
        corpo: {
          dados: { competencia: null, geral: placarExemplo({ abertas: 0, naoApuradas: 3 }) },
        },
      },
    });
    renderizarComConsultas(<TelaDePendencias />);
    expect(
      await screen.findByText(/Nenhuma pendência aberta, mas 3 notas esperam conferência/),
    ).toBeInTheDocument();
  });

  it("erro tem nova tentativa", async () => {
    simularApi({ ...base(), "GET /api/v1/causas": erroDaApi(500, "ERRO_INTERNO", "Falhou") });
    renderizarComConsultas(<TelaDePendencias />);
    expect(await screen.findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("aba Para conferir à mão lista as notas e explica os motivos", async () => {
    navegar.parametros = "aba=a-conferir";
    simularApi({
      ...base(),
      "GET /api/v1/notas": {
        corpo: comPaginacao([
          notaAnalisadaExemplo({ resultado: "nao_apurado", pendenciasAbertas: 0 }),
        ]),
      },
    });
    renderizarComConsultas(<TelaDePendencias />);
    expect(
      await screen.findByText("Para conferir à mão", { selector: "span" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Falta a alíquota do Simples")).toBeInTheDocument();
  });

  it("aba Notas faltando escreve o texto e leva ao link de envio", async () => {
    navegar.parametros = "aba=faltando";
    simularApi({
      ...base(),
      "GET /api/v1/analise/faltando": { corpo: comPaginacao([faltandoExemplo()]) },
    });
    renderizarComConsultas(<TelaDePendencias />);
    expect(await screen.findByText(/Falta a NF-e número 18.201/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pedir ao cliente" })).toHaveAttribute(
      "href",
      expect.stringContaining("aba=link-de-envio"),
    );
  });

  it("ver as notas mostra a nota e não renderiza `dados`", async () => {
    const usuario = userEvent.setup();
    simularApi({
      ...base(),
      [`GET /api/v1/causas/${ID_CAUSA}/pendencias`]: {
        corpo: comPaginacao([
          pendenciaExemplo({ dados: { mensagemDoLeiaute: "SEGREDO-DE-TESTE" } }),
        ]),
      },
    });
    renderizarComConsultas(<TelaDePendencias />);
    await screen.findByRole("list", { name: "Causas abertas" });
    await usuario.click(screen.getAllByRole("button", { name: "Ver as notas" })[0]!);
    expect(await screen.findByText(/NF-e 18.204/)).toBeInTheDocument();
    expect(
      screen.getByText(/Declarado: R\$ 10,00 · O motor calculou: R\$ 12,50/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/SEGREDO-DE-TESTE/)).not.toBeInTheDocument();
  });
});

describe("Pendências: escrita", () => {
  const baixar = (resposta: unknown) => ({
    ...base(),
    [`POST /api/v1/causas/${ID_CAUSA}/corrigir`]: resposta as never,
    [`POST /api/v1/causas/${ID_CAUSA}/reabrir`]: { corpo: { dados: { alteradas: 6 } } },
  });

  it("marcar como resolvida avisa, com Desfazer que chama reabrirCausa", async () => {
    let tirada = false;
    const rotas = baixar({ corpo: { dados: { alteradas: 6 } } });
    rotas["GET /api/v1/causas"] = (() => ({
      corpo: comPaginacao(
        tirada ? [causaExemplo({ id: OUTRA })] : [causaExemplo(), causaExemplo({ id: OUTRA })],
      ),
    })) as never;
    const { pedidos } = simularApi(rotas);
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDePendencias />);
    const lista = await screen.findByRole("list", { name: "Causas abertas" });
    tirada = true;
    await usuario.click(
      within(lista).getAllByRole("button", { name: "Marcar como resolvida" })[0]!,
    );
    expect(
      await screen.findByText(/6 notas de Distribuidora Ponte Alta Ltda marcadas como resolvidas/),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: "Marcar como resolvida" })).toHaveLength(1),
    );
    await usuario.click(screen.getByRole("button", { name: "Desfazer" }));
    await waitFor(() =>
      expect(pedidos.some((p) => p.caminho === `/api/v1/causas/${ID_CAUSA}/reabrir`)).toBe(true),
    );
  });

  it("resolver a única causa mantém o aviso com Desfazer, mesmo com a lista vazia", async () => {
    let tirada = false;
    const rotas = baixar({ corpo: { dados: { alteradas: 6 } } });
    rotas["GET /api/v1/causas"] = (() => ({
      corpo: comPaginacao(tirada ? [] : [causaExemplo()]),
    })) as never;
    const { pedidos } = simularApi(rotas);
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDePendencias />);
    const lista = await screen.findByRole("list", { name: "Causas abertas" });
    tirada = true;
    await usuario.click(within(lista).getByRole("button", { name: "Marcar como resolvida" }));
    expect(await screen.findByText(/marcadas como resolvidas/)).toBeInTheDocument();
    expect(await screen.findByText(/Nenhuma pendência aberta/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Desfazer" }));
    await waitFor(() =>
      expect(pedidos.some((p) => p.caminho === `/api/v1/causas/${ID_CAUSA}/reabrir`)).toBe(true),
    );
  });

  it("erro do servidor mostra o motivo em texto", async () => {
    simularApi(baixar(erroDaApi(500, "ERRO_INTERNO", "Falhou de verdade.")));
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDePendencias />);
    const lista = await screen.findByRole("list", { name: "Causas abertas" });
    await usuario.click(
      within(lista).getAllByRole("button", { name: "Marcar como resolvida" })[0]!,
    );
    expect(await screen.findByText(/Falhou de verdade/)).toBeInTheDocument();
    expect(within(lista).getAllByRole("button", { name: "Marcar como resolvida" })).toHaveLength(2);
  });

  it("ignorar usa só os quatro motivos, sem campo de texto, e conta as notas", async () => {
    const { pedidos } = simularApi({
      ...base(),
      [`POST /api/v1/causas/${ID_CAUSA}/ignorar`]: { corpo: { dados: { alteradas: 6 } } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDePendencias />);
    const lista = await screen.findByRole("list", { name: "Causas abertas" });
    await usuario.click(within(lista).getAllByRole("button", { name: "Ignorar…" })[0]!);
    const dialogo = await screen.findByRole("dialog", { name: "Por que ignorar?" });
    expect(within(dialogo).getAllByRole("radio")).toHaveLength(4);
    expect(within(dialogo).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(dialogo).getByText(/6 notas serão ignoradas/)).toBeInTheDocument();
    await usuario.click(
      within(dialogo).getByRole("radio", { name: "O escritório aceita este risco" }),
    );
    await usuario.click(within(dialogo).getByRole("button", { name: "Ignorar" }));
    await waitFor(() =>
      expect(pedidos.find((p) => p.caminho.endsWith("/ignorar"))?.corpo).toEqual({
        motivo: "risco_aceito",
      }),
    );
  });

  it("leitura não vê botões de escrever e lê a frase de acesso", async () => {
    simularApi(base("leitura"));
    renderizarComConsultas(<TelaDePendencias />);
    await screen.findByRole("list", { name: "Causas abertas" });
    expect(screen.getByText("O seu acesso é só de leitura.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Marcar como resolvida" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ignorar…" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Ver as notas" }).length).toBeGreaterThan(0);
  });

  it("conta suspensa desabilita com a razão escrita", async () => {
    simularApi(base("dono", true));
    renderizarComConsultas(<TelaDePendencias />);
    await screen.findByRole("list", { name: "Causas abertas" });
    await screen.findByText(/A conta está só para leitura/);
    for (const b of screen.getAllByRole("button", { name: "Marcar como resolvida" }))
      expect(b).toBeDisabled();
  });

  it("as letras só agem com o foco na lista e nunca em campo", async () => {
    const { pedidos } = simularApi(baixar({ corpo: { dados: { alteradas: 6 } } }));
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDePendencias />);
    const lista = await screen.findByRole("list", { name: "Causas abertas" });
    // Fora da lista, R não faz nada.
    await usuario.keyboard("r");
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
    // Dentro de um campo, também não.
    await usuario.click(screen.getByRole("combobox", { name: "Tipo de pendência" }));
    await usuario.keyboard("r");
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
    // Com o foco na causa, a seta move e o R resolve.
    const itens = within(lista)
      .getAllByRole("listitem")
      .filter((i) => i.hasAttribute("data-causa-id"));
    itens[0]!.focus();
    await usuario.keyboard("{ArrowDown}");
    expect(itens[1]).toHaveFocus();
    await usuario.keyboard("{ArrowUp}r");
    await waitFor(() => expect(pedidos.some((p) => p.caminho.endsWith("/corrigir"))).toBe(true));
  });

  it("? abre a janela de atalhos; leitura não vê as linhas de escrita", async () => {
    simularApi(base("leitura"));
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDePendencias />);
    await screen.findByRole("list", { name: "Causas abertas" });
    await usuario.keyboard("?");
    const janela = await screen.findByRole("dialog", { name: "Atalhos de teclado" });
    expect(within(janela).queryByText("Ignorar, com o motivo")).not.toBeInTheDocument();
    expect(within(janela).getByText("Abre a busca")).toBeInTheDocument();
  });
});
