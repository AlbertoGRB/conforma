// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ItemQuarentena } from "@/shared/contratos/v1-entrada";
import { comPaginacao, erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { ListaDaQuarentena } from "./lista-da-quarentena";

afterEach(() => vi.unstubAllGlobals());

const assinatura: ItemQuarentena = {
  id: "q-1",
  loteId: "l-1",
  origem: "email",
  motivo: "assinatura_invalida",
  nomeArquivo: "nfe-18233.xml",
  chaveMascarada: "…123456",
  cnpjEmitente: "11222333000181",
  recebidoEm: "2026-11-20T12:00:00.000Z",
};
const boleto: ItemQuarentena = {
  id: "q-2",
  loteId: "l-1",
  origem: "upload",
  motivo: "nao_e_nota",
  nomeArquivo: "boleto-novembro.pdf",
  chaveMascarada: null,
  cnpjEmitente: null,
  recebidoEm: "2026-11-20T12:00:00.000Z",
};

const base = { "GET /api/v1/eu": { corpo: { dados: euExemplo() } } };
const comItens = {
  ...base,
  "GET /api/v1/quarentena": { corpo: comPaginacao([assinatura, boleto]) },
};

describe("ListaDaQuarentena", () => {
  it("lista os arquivos com o motivo, chave mascarada, e passa no axe", async () => {
    simularApi(comItens);
    const { container } = renderizarComConsultas(<ListaDaQuarentena />);

    expect(await screen.findByText("nfe-18233.xml")).toBeInTheDocument();
    expect(screen.getByText("…123456")).toBeInTheDocument();
    expect(screen.getByText("11.222.333/0001-81")).toBeInTheDocument();
    expect(screen.getByText(/A assinatura digital não confere/)).toBeInTheDocument();
    expect(screen.getByText(/O arquivo não é uma nota fiscal/)).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("só oferece Liberar nos motivos liberáveis", async () => {
    simularApi(comItens);
    renderizarComConsultas(<ListaDaQuarentena />);
    await screen.findByText("nfe-18233.xml");

    const linhaDaAssinatura = screen.getByText("nfe-18233.xml").closest("tr")!;
    const linhaDoBoleto = screen.getByText("boleto-novembro.pdf").closest("tr")!;
    expect(within(linhaDaAssinatura).getByRole("button", { name: "Liberar" })).toBeInTheDocument();
    expect(
      within(linhaDoBoleto).queryByRole("button", { name: "Liberar" }),
    ).not.toBeInTheDocument();
    expect(within(linhaDoBoleto).getByRole("button", { name: "Descartar" })).toBeInTheDocument();
  });

  it("liberar avisa quando o cliente foi cadastrado e recarrega a lista", async () => {
    const { pedidos } = simularApi({
      ...comItens,
      "POST /api/v1/quarentena/q-1/liberar": {
        corpo: { dados: { notaId: "n-1", clienteCriado: true } },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ListaDaQuarentena />);

    await usuario.click(await screen.findByRole("button", { name: "Liberar" }));
    expect(await screen.findByText("Nota liberada e cliente cadastrado.")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        pedidos.filter((p) => p.metodo === "GET" && p.caminho.endsWith("/quarentena")),
      ).toHaveLength(2),
    );
  });

  it("descartar pede confirmação antes de mandar", async () => {
    const { pedidos } = simularApi({
      ...comItens,
      "POST /api/v1/quarentena/q-2/descartar": { status: 204 },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ListaDaQuarentena />);
    await screen.findByText("boleto-novembro.pdf");

    const linha = screen.getByText("boleto-novembro.pdf").closest("tr")!;
    await usuario.click(within(linha).getByRole("button", { name: "Descartar" }));
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
    expect(screen.getByText("Descartar este arquivo? Ele não volta.")).toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Sim, descartar" }));
    expect(await screen.findByText("Arquivo descartado.")).toBeInTheDocument();
    expect(pedidos.some((p) => p.metodo === "POST" && p.caminho.endsWith("/q-2/descartar"))).toBe(
      true,
    );
  });

  it("filtra por motivo e volta para a primeira página", async () => {
    const { simulado } = simularApi(comItens);
    const usuario = userEvent.setup();
    renderizarComConsultas(<ListaDaQuarentena />);
    await screen.findByText("nfe-18233.xml");

    await usuario.selectOptions(screen.getByRole("combobox", { name: "Motivo" }), "nao_e_nota");
    await waitFor(() =>
      expect(simulado.mock.calls.map((c) => String(c[0]))).toContain(
        "/api/v1/quarentena?pagina=1&motivo=nao_e_nota",
      ),
    );
  });

  it("quarentena vazia e filtro sem resultado têm textos próprios", async () => {
    simularApi({ ...base, "GET /api/v1/quarentena": { corpo: comPaginacao([]) } });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ListaDaQuarentena />);
    expect(await screen.findByText("A quarentena está vazia")).toBeInTheDocument();

    await usuario.selectOptions(screen.getByRole("combobox", { name: "Motivo" }), "arquivo_grande");
    expect(await screen.findByText("Nenhum arquivo com esse motivo")).toBeInTheDocument();
  });

  it("quem só lê vê a lista sem os botões", async () => {
    simularApi({
      ...comItens,
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel: "leitura" }) } },
    });
    renderizarComConsultas(<ListaDaQuarentena />);
    await screen.findByText("nfe-18233.xml");
    expect(await screen.findByText(/acesso só de leitura/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Liberar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Descartar" })).not.toBeInTheDocument();
  });

  it("mostra o erro com o código para o suporte e deixa tentar de novo", async () => {
    simularApi({
      ...base,
      "GET /api/v1/quarentena": {
        status: 500,
        corpo: {
          erro: { codigo: "ERRO_INTERNO", mensagem: "Algo deu errado.", idRequisicao: "req-77" },
        },
      },
    });
    renderizarComConsultas(<ListaDaQuarentena />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Código para o suporte: req-77.");
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("erro ao liberar aparece na tela", async () => {
    simularApi({
      ...comItens,
      "POST /api/v1/quarentena/q-1/liberar": erroDaApi(
        422,
        "REGRA_DE_NEGOCIO",
        "Esse arquivo já foi resolvido.",
      ),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ListaDaQuarentena />);
    await usuario.click(await screen.findByRole("button", { name: "Liberar" }));
    expect(await screen.findByText("Esse arquivo já foi resolvido.")).toBeInTheDocument();
  });
});
