// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DadosDaNota } from "@/shared/contratos/v1-aviso";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import type { GeradorDeDanfse } from "@/shared/danfse";
import { TETO_DO_XML_EM_BYTES } from "@/shared/danfse";
import { PainelDoDanfse } from "./painel-do-danfse";

const NOTA = "aaaaaaaa-aaaa-4aaa-8aaa-000000000009";
const URL_DO_XML = "https://armazenamento.test/nota.xml?t=1";
const CPF = "12345678909";
const XML_COM_CPF = `<NFSe><toma><CPF>${CPF}</CPF></toma></NFSe>`;
const XML_SEM_CPF = "<NFSe><emit><CNPJ>11222333000181</CNPJ></emit></NFSe>";

const disponivel: DadosDaNota["danfse"] = {
  disponivel: true,
  motivo: null,
  situacao: "valida",
  xmlApagadoEm: null,
};

let xmlDoArmazenamento = XML_COM_CPF;

function prepararRede(extra: Parameters<typeof simularApi>[0] = {}) {
  const { pedidos, simulado } = simularApi({
    [`GET /api/v1/notas/${NOTA}/xml`]: {
      corpo: { dados: { url: URL_DO_XML, expiraEm: "2027-02-10T12:01:00.000Z" } },
    },
    [`POST /api/v1/notas/${NOTA}/cpf-exibido`]: { status: 204 },
    ...extra,
  });
  const baixados: string[] = [];
  vi.stubGlobal("fetch", async (entrada: string, init?: RequestInit) => {
    if (entrada === URL_DO_XML) {
      baixados.push(entrada);
      return new Response(xmlDoArmazenamento, { status: 200 });
    }
    return simulado(entrada, init);
  });
  return { pedidos, baixados };
}

function geradorFalso(comportamento?: (xml: string) => Promise<Uint8Array>) {
  const gerar = vi.fn(
    comportamento ?? (async () => new Uint8Array([0x25, 0x50, 0x44, 0x46])),
  ) as unknown as GeradorDeDanfse["gerar"] & ReturnType<typeof vi.fn>;
  const encerrar = vi.fn();
  const criar = vi.fn((): GeradorDeDanfse => ({ gerar, encerrar }));
  return { gerar: gerar as ReturnType<typeof vi.fn>, encerrar, criar };
}

beforeEach(() => {
  xmlDoArmazenamento = XML_COM_CPF;
  URL.createObjectURL = vi.fn(() => "blob:http://localhost/danfse-1");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.unstubAllGlobals());

describe("PainelDoDanfse", () => {
  it("NF-e e NFC-e não têm DANFSe: manda baixar o XML", () => {
    const { criar } = geradorFalso();
    renderizarComConsultas(
      <PainelDoDanfse
        notaId={NOTA}
        danfse={{ ...disponivel, disponivel: false, motivo: "nao_e_nfse" }}
        papel="dono"
        criarGerador={criar}
      />,
    );
    expect(
      screen.getByText("O Conforma gera o DANFSe da NFS-e; para esta nota, baixe o XML"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Abrir o DANFSe" })).not.toBeInTheDocument();
    expect(criar).not.toHaveBeenCalled();
  });

  it("XML apagado pela retenção diz isso e a data, e não gera nada", () => {
    renderizarComConsultas(
      <PainelDoDanfse
        notaId={NOTA}
        danfse={{
          disponivel: false,
          motivo: "xml_apagado",
          situacao: "valida",
          xmlApagadoEm: "2027-03-05T12:00:00.000Z",
        }}
        papel="dono"
        criarGerador={geradorFalso().criar}
      />,
    );
    expect(screen.getByText(/O arquivo XML foi apagado em 05\/03\/2027/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Abrir o DANFSe" })).not.toBeInTheDocument();
  });

  it("leitura não baixa o XML, então não abre o DANFSe", () => {
    renderizarComConsultas(
      <PainelDoDanfse
        notaId={NOTA}
        danfse={disponivel}
        papel="leitura"
        criarGerador={geradorFalso().criar}
      />,
    );
    expect(screen.getByText(/Seu acesso não inclui baixar o XML/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Abrir o DANFSe" })).not.toBeInTheDocument();
  });

  it("nada é baixado nem criado até o clique", () => {
    const { baixados } = prepararRede();
    const { criar } = geradorFalso();
    renderizarComConsultas(
      <PainelDoDanfse notaId={NOTA} danfse={disponivel} papel="dono" criarGerador={criar} />,
    );
    expect(screen.getByRole("button", { name: "Abrir o DANFSe" })).toBeInTheDocument();
    expect(criar).not.toHaveBeenCalled();
    expect(baixados).toHaveLength(0);
  });

  it("gera com o CPF mascarado, mostra o PDF no quadro e oferece Baixar PDF", async () => {
    prepararRede();
    const { gerar, criar } = geradorFalso();
    const { container } = renderizarComConsultas(
      <PainelDoDanfse notaId={NOTA} danfse={disponivel} papel="dono" criarGerador={criar} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Abrir o DANFSe" }));

    const quadro = await screen.findByTitle("DANFSe da nota");
    expect(quadro).toHaveAttribute("src", "blob:http://localhost/danfse-1");
    expect(screen.getByRole("link", { name: "Baixar PDF" })).toHaveAttribute(
      "href",
      "blob:http://localhost/danfse-1",
    );
    const [xmlEnviado, situacao] = gerar.mock.calls[0] as [string, string];
    expect(xmlEnviado).toContain("<CPF>***456789**</CPF>");
    expect(xmlEnviado).not.toContain(CPF);
    expect(situacao).toBe("valida");
    // O axe não entra em quadro do jsdom; o quadro é só o leitor de PDF do navegador.
    container.querySelector("iframe")?.remove();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("anuncia a geração por aria-live e passa a situação cancelada ao gerador", async () => {
    prepararRede();
    let liberar: (pdf: Uint8Array) => void = () => {};
    const { gerar, criar } = geradorFalso(() => new Promise((r) => (liberar = r)));
    renderizarComConsultas(
      <PainelDoDanfse
        notaId={NOTA}
        danfse={{ ...disponivel, situacao: "cancelada" }}
        papel="analista"
        criarGerador={criar}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Abrir o DANFSe" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Gerando o DANFSe");
    expect(screen.getByRole("button", { name: /Abrir o DANFSe/ })).toBeDisabled();
    liberar(new Uint8Array([1]));
    await screen.findByTitle("DANFSe da nota");
    expect(screen.getByRole("status")).toHaveTextContent("DANFSe pronto");
    expect(gerar.mock.calls[0]![1]).toBe("cancelada");
  });

  it("Mostrar CPF grava a trilha e só então gera com o XML original", async () => {
    const { pedidos } = prepararRede();
    const { gerar, criar } = geradorFalso();
    renderizarComConsultas(
      <PainelDoDanfse notaId={NOTA} danfse={disponivel} papel="dono" criarGerador={criar} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Abrir o DANFSe" }));
    await screen.findByTitle("DANFSe da nota");

    await userEvent.click(screen.getByRole("button", { name: "Mostrar CPF" }));
    await waitFor(() => expect(gerar).toHaveBeenCalledTimes(2));
    expect((gerar.mock.calls[1] as [string])[0]).toContain(`<CPF>${CPF}</CPF>`);
    expect(
      pedidos.some((p) => p.metodo === "POST" && p.caminho === `/api/v1/notas/${NOTA}/cpf-exibido`),
    ).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Ocultar CPF" }));
    await waitFor(() => expect(gerar).toHaveBeenCalledTimes(3));
    expect((gerar.mock.calls[2] as [string])[0]).not.toContain(CPF);
  });

  it("se a trilha falha, o CPF não aparece", async () => {
    prepararRede({
      [`POST /api/v1/notas/${NOTA}/cpf-exibido`]: erroDaApi(403, "SEM_PERMISSAO", "Sem permissão."),
    });
    const { gerar, criar } = geradorFalso();
    renderizarComConsultas(
      <PainelDoDanfse notaId={NOTA} danfse={disponivel} papel="dono" criarGerador={criar} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Abrir o DANFSe" }));
    await screen.findByTitle("DANFSe da nota");
    await userEvent.click(screen.getByRole("button", { name: "Mostrar CPF" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sem permissão.");
    expect(gerar).toHaveBeenCalledTimes(1);
  });

  it("XML sem CPF não oferece Mostrar CPF", async () => {
    xmlDoArmazenamento = XML_SEM_CPF;
    prepararRede();
    renderizarComConsultas(
      <PainelDoDanfse
        notaId={NOTA}
        danfse={disponivel}
        papel="dono"
        criarGerador={geradorFalso().criar}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Abrir o DANFSe" }));
    await screen.findByTitle("DANFSe da nota");
    expect(screen.queryByRole("button", { name: "Mostrar CPF" })).not.toBeInTheDocument();
  });

  it("XML acima de 5 MiB é recusado antes do gerador", async () => {
    xmlDoArmazenamento = "a".repeat(TETO_DO_XML_EM_BYTES + 1);
    prepararRede();
    const { gerar, criar } = geradorFalso();
    renderizarComConsultas(
      <PainelDoDanfse notaId={NOTA} danfse={disponivel} papel="dono" criarGerador={criar} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Abrir o DANFSe" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("passa de 5 MiB");
    expect(gerar).not.toHaveBeenCalled();
  });

  it("falha do gerador mostra o erro e deixa tentar de novo", async () => {
    prepararRede();
    const { gerar, criar } = geradorFalso(async () => {
      throw new Error("O gerador do DANFSe não confere com o esperado.");
    });
    renderizarComConsultas(
      <PainelDoDanfse notaId={NOTA} danfse={disponivel} papel="dono" criarGerador={criar} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Abrir o DANFSe" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("não confere com o esperado");
    gerar.mockResolvedValueOnce(new Uint8Array([1]));
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByTitle("DANFSe da nota")).toBeInTheDocument();
  });

  it("libera o PDF e encerra o Worker quando a tela sai", async () => {
    prepararRede();
    const { criar, encerrar } = geradorFalso();
    const { unmount } = renderizarComConsultas(
      <PainelDoDanfse notaId={NOTA} danfse={disponivel} papel="dono" criarGerador={criar} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Abrir o DANFSe" }));
    await screen.findByTitle("DANFSe da nota");
    unmount();
    expect(encerrar).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:http://localhost/danfse-1");
  });
});
