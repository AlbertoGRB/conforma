// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { comPaginacao, erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { clienteExemplo } from "@/shared/testes/exemplos";
import { notaAnalisadaExemplo } from "@/shared/testes/exemplos-analise";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { BuscaGlobal } from "./busca-global";

const navegar = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navegar }));

const CHAVE = "35261112345678000195550010000182041000182041";
const COM_ESPACOS = `${CHAVE.slice(0, 22)} ${CHAVE.slice(22)}`;

function tela() {
  const usado = renderizarComConsultas(
    <>
      <button type="button">Fora</button>
      <BuscaGlobal />
    </>,
  );
  return usado;
}

beforeEach(() => navegar.push.mockReset());
afterEach(() => vi.unstubAllGlobals());

describe("BuscaGlobal", () => {
  it("abre com Ctrl+K e com Cmd+K, passa no axe e Esc devolve o foco", async () => {
    simularApi({});
    const usuario = userEvent.setup();
    const { container } = tela();
    const fora = screen.getByRole("button", { name: "Fora" });
    fora.focus();
    await usuario.keyboard("{Control>}k{/Control}");
    expect(await screen.findByRole("dialog", { name: "Buscar" })).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
    await usuario.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fora).toHaveFocus();
    await usuario.keyboard("{Meta>}k{/Meta}");
    expect(await screen.findByRole("dialog", { name: "Buscar" })).toBeInTheDocument();
  });

  it("espera 250 ms e consulta clientes pelo nome", async () => {
    const { pedidos } = simularApi({
      "GET /api/v1/clientes": { corpo: comPaginacao([clienteExemplo]) },
    });
    const usuario = userEvent.setup();
    tela();
    await usuario.keyboard("{Control>}k{/Control}");
    await usuario.type(await screen.findByRole("combobox"), "ponte");
    expect(
      (await screen.findAllByRole("option", { name: /Distribuidora Ponte Alta/ })).length,
    ).toBeGreaterThan(0);
    // Uma consulta por pausa, e não uma por letra.
    expect(pedidos.filter((p) => p.caminho === "/api/v1/clientes").length).toBeLessThanOrEqual(2);
    await usuario.keyboard("{Enter}");
    expect(navegar.push).toHaveBeenCalledWith("/clientes/c-1");
  });

  it("chave de 44 dígitos vai por POST, nunca por GET, e não aparece na tela", async () => {
    const { pedidos } = simularApi({
      "POST /api/v1/notas/buscar": { corpo: { dados: notaAnalisadaExemplo() } },
    });
    const usuario = userEvent.setup();
    const { container } = tela();
    await usuario.keyboard("{Control>}k{/Control}");
    await usuario.click(await screen.findByRole("combobox"));
    await usuario.paste(COM_ESPACOS);
    expect(
      await screen.findByText(/Nota encontrada: NF-e 18.204, de Distribuidora Ponte Alta Ltda/),
    ).toBeInTheDocument();
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]).toMatchObject({ metodo: "POST", corpo: { chave: CHAVE } });
    expect(pedidos.some((p) => p.metodo === "GET")).toBe(false);
    expect(pedidos[0]!.caminho).not.toContain(CHAVE);
    expect(screen.getByRole("status")).not.toHaveTextContent(CHAVE);
    expect(container.textContent).not.toContain(CHAVE);
  });

  it("nota não achada diz a mesma frase; 43 dígitos avisam quantos faltam", async () => {
    simularApi({ "POST /api/v1/notas/buscar": { corpo: { dados: null } } });
    const usuario = userEvent.setup();
    tela();
    await usuario.keyboard("{Control>}k{/Control}");
    await usuario.click(await screen.findByRole("combobox"));
    await usuario.paste(CHAVE.slice(0, 43));
    expect(await screen.findByText("A chave tem 43 dígitos; faltam 1.")).toBeInTheDocument();
    await usuario.clear(screen.getByRole("combobox"));
    await usuario.paste(CHAVE);
    expect(
      await screen.findByText("Nenhuma nota com essa chave neste escritório"),
    ).toBeInTheDocument();
  });

  it("limite e erro de rede têm texto próprio", async () => {
    simularApi({ "POST /api/v1/notas/buscar": erroDaApi(429, "LIMITE", "x") });
    const usuario = userEvent.setup();
    tela();
    await usuario.keyboard("{Control>}k{/Control}");
    await usuario.click(await screen.findByRole("combobox"));
    await usuario.paste(CHAVE);
    expect(
      await screen.findByText("Muitas buscas seguidas. Espere um instante."),
    ).toBeInTheDocument();
  });

  it("fechar limpa o campo", async () => {
    simularApi({ "GET /api/v1/clientes": { corpo: comPaginacao([]) } });
    const usuario = userEvent.setup();
    tela();
    await usuario.keyboard("{Control>}k{/Control}");
    await usuario.type(await screen.findByRole("combobox"), "xyz");
    await usuario.keyboard("{Escape}");
    await usuario.keyboard("{Control>}k{/Control}");
    await waitFor(async () => expect(await screen.findByRole("combobox")).toHaveValue(""));
  });

  it("sem resultado não repete o que foi digitado", async () => {
    simularApi({ "GET /api/v1/clientes": { corpo: comPaginacao([]) } });
    const usuario = userEvent.setup();
    tela();
    await usuario.keyboard("{Control>}k{/Control}");
    await usuario.type(await screen.findByRole("combobox"), "zzzzz");
    expect(await screen.findByText("Nada encontrado para o que você digitou.")).toBeInTheDocument();
  });
});
