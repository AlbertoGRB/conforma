// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Exportacao } from "@/shared/contratos/v1-exportacao";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { ExportarDados } from "./exportar-dados";

const baixarMock = vi.hoisted(() => vi.fn());
vi.mock("./abrir-download", () => ({ abrirDownload: baixarMock }));

const LISTA = "GET /api/v1/exportacoes";
const PEDIR = "POST /api/v1/exportacoes";

function exportacao(parcial: Partial<Exportacao> = {}): Exportacao {
  return {
    id: "e-1",
    situacao: "pronta",
    tamanhoBytes: 1_572_864,
    criadoEm: "2026-12-03T12:00:00.000Z",
    prontaEm: "2026-12-03T12:01:00.000Z",
    venceEm: "2026-12-10T12:01:00.000Z",
    motivoFalha: null,
    ...parcial,
  };
}

function tela() {
  return renderizarComConsultas(<ExportarDados intervaloMs={20} />);
}

beforeEach(() => baixarMock.mockReset());
afterEach(() => vi.unstubAllGlobals());

describe("exportar dados", () => {
  it("explica o que vai e o que não vai no arquivo", async () => {
    simularApi({ [LISTA]: { corpo: { dados: [] } } });
    tela();
    expect(
      await screen.findByRole("heading", { name: "Exportar dados do escritório" }),
    ).toBeVisible();
    expect(screen.getByText(/não traz CPF, XML nem o texto das mensagens/)).toBeVisible();
    expect(await screen.findByText("Nenhuma exportação pedida ainda.")).toBeVisible();
  });

  it("pede a exportação e mostra a lista de novo", async () => {
    let pedida = false;
    const api = simularApi({
      [LISTA]: () => ({
        corpo: { dados: pedida ? [exportacao({ situacao: "pronta" })] : [] },
      }),
      [PEDIR]: () => {
        pedida = true;
        return { status: 202, corpo: { dados: exportacao({ situacao: "na_fila" }) } };
      },
    });
    tela();
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole("button", { name: "Pedir exportação" }));
    expect(await screen.findByText("Pronta")).toBeVisible();
    expect(api.pedidos.some((p) => p.metodo === "POST")).toBe(true);
  });

  it("enquanto gera, desabilita o botão e atualiza a lista sozinha", async () => {
    let chamadas = 0;
    simularApi({
      [LISTA]: () => {
        chamadas += 1;
        return {
          corpo: {
            dados: [exportacao({ situacao: chamadas < 3 ? "gerando" : "pronta" })],
          },
        };
      },
    });
    tela();
    expect(await screen.findByText("Gerando")).toBeVisible();
    expect(screen.getByRole("button", { name: "Pedir exportação" })).toBeDisabled();
    expect(await screen.findByText("Pronta")).toBeVisible();
    expect(screen.getByRole("button", { name: "Pedir exportação" })).toBeEnabled();
  });

  it("mostra tamanho e vencimento e baixa pela URL assinada", async () => {
    simularApi({
      [LISTA]: { corpo: { dados: [exportacao()] } },
      "GET /api/v1/exportacoes/e-1/arquivo": {
        corpo: {
          dados: {
            url: "https://storage.exemplo/arquivo.zip?token=x",
            expiraEm: "2026-12-03T12:05:00.000Z",
            nomeDoArquivo: "exportacao.zip",
          },
        },
      },
    });
    tela();
    const linha = (await screen.findByText("1,5 MB")).closest("tr")!;
    await userEvent.setup().click(within(linha).getByRole("button", { name: "Baixar" }));
    await waitFor(() =>
      expect(baixarMock).toHaveBeenCalledWith("https://storage.exemplo/arquivo.zip?token=x"),
    );
  });

  it("só oferece Baixar nas prontas e explica a falha", async () => {
    simularApi({
      [LISTA]: {
        corpo: {
          dados: [
            exportacao({ id: "e-2", situacao: "falhou", motivoFalha: "tempo_esgotado" }),
            exportacao({ id: "e-3", situacao: "expirada", venceEm: null }),
          ],
        },
      },
    });
    tela();
    expect(await screen.findByText("Falhou")).toBeVisible();
    expect(screen.getByText("A exportação demorou demais. Peça de novo.")).toBeVisible();
    expect(screen.getByText("Expirada")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Baixar" })).toBeNull();
  });

  it("avisa quando o limite de 3 por dia acabou", async () => {
    simularApi({
      [LISTA]: { corpo: { dados: [] } },
      [PEDIR]: erroDaApi(429, "LIMITE", "Muitas tentativas."),
    });
    tela();
    await userEvent.setup().click(await screen.findByRole("button", { name: "Pedir exportação" }));
    expect(await screen.findByText(/Você já pediu 3 exportações hoje/)).toBeVisible();
  });

  it("não tem violações de acessibilidade", async () => {
    simularApi({ [LISTA]: { corpo: { dados: [exportacao()] } } });
    const { container } = tela();
    await screen.findByText("Pronta");
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });
});
