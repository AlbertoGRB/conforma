// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TETO_DO_XML_EM_BYTES, type GeradorDeDanfse } from "@/shared/danfse";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { DanfseNoNavegador } from "./danfse-no-navegador";

const CPF = "12345678909";
const XML_COM_CPF = `<NFSe><toma><CPF>${CPF}</CPF></toma></NFSe>`;
const XML_SEM_CPF = "<NFSe><emit><CNPJ>11222333000181</CNPJ></emit></NFSe>";

function geradorFalso(comportamento?: (xml: string) => Promise<Uint8Array>) {
  const gerar = vi.fn(comportamento ?? (async () => new Uint8Array([0x25, 0x50, 0x44, 0x46])));
  const encerrar = vi.fn();
  const criar = vi.fn((): GeradorDeDanfse => ({
    gerar: gerar as GeradorDeDanfse["gerar"],
    encerrar,
  }));
  return { gerar, encerrar, criar };
}

const arquivo = (conteudo: string, nome = "nota.xml") =>
  new File([conteudo], nome, { type: "text/xml" });

let rede: ReturnType<typeof vi.fn>;
beforeEach(() => {
  rede = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", rede);
  URL.createObjectURL = vi.fn(() => "blob:http://localhost/danfse-publico");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.unstubAllGlobals());

async function escolher(conteudo: string, nome?: string) {
  await userEvent.upload(screen.getByLabelText("Escolha o XML da NFS-e"), arquivo(conteudo, nome));
}

describe("DanfseNoNavegador", () => {
  it("diz que o XML não sai do computador e não cria o gerador antes de escolher o arquivo", () => {
    const { criar } = geradorFalso();
    renderizarComConsultas(<DanfseNoNavegador criarGerador={criar} />);
    expect(screen.getByRole("heading", { name: "DANFSe no navegador" })).toBeInTheDocument();
    expect(screen.getByText(/não sai do seu computador/i)).toBeInTheDocument();
    expect(criar).not.toHaveBeenCalled();
  });

  it("gera o PDF no navegador, com o CPF mascarado, e não faz nenhuma requisição", async () => {
    const { gerar, criar } = geradorFalso();
    const { container } = renderizarComConsultas(<DanfseNoNavegador criarGerador={criar} />);
    await escolher(XML_COM_CPF);

    const quadro = await screen.findByTitle("DANFSe do arquivo escolhido");
    expect(quadro).toHaveAttribute("src", "blob:http://localhost/danfse-publico");
    expect(screen.getByRole("link", { name: "Baixar PDF" })).toHaveAttribute(
      "href",
      "blob:http://localhost/danfse-publico",
    );
    expect(screen.getByRole("status")).toHaveTextContent("DANFSe pronto.");
    const [xmlEnviado, situacao] = gerar.mock.calls[0] as unknown as [string, string];
    expect(xmlEnviado).toContain("<CPF>***456789**</CPF>");
    expect(xmlEnviado).not.toContain(CPF);
    expect(situacao).toBe("valida");
    expect(rede).not.toHaveBeenCalled();

    container.querySelector("iframe")?.remove();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("anuncia a geração em andamento por aria-live", async () => {
    let liberar: (pdf: Uint8Array) => void = () => {};
    const { criar } = geradorFalso(() => new Promise((r) => (liberar = r)));
    renderizarComConsultas(<DanfseNoNavegador criarGerador={criar} />);
    await escolher(XML_SEM_CPF);
    expect(await screen.findByRole("status")).toHaveTextContent("Gerando o DANFSe");
    liberar(new Uint8Array([1]));
    await screen.findByTitle("DANFSe do arquivo escolhido");
  });

  it("só oferece mostrar o CPF quando o XML tem CPF, e regenera com o XML original", async () => {
    const { gerar, criar } = geradorFalso();
    renderizarComConsultas(<DanfseNoNavegador criarGerador={criar} />);
    await escolher(XML_SEM_CPF);
    await screen.findByTitle("DANFSe do arquivo escolhido");
    expect(screen.queryByLabelText(/Mostrar o CPF/)).not.toBeInTheDocument();

    await escolher(XML_COM_CPF);
    const caixa = await screen.findByLabelText(/Mostrar o CPF/);
    expect(caixa).not.toBeChecked();
    await userEvent.click(caixa);
    await waitFor(() => expect(gerar).toHaveBeenCalledTimes(3));
    expect((gerar.mock.calls[2] as unknown as [string])[0]).toContain(`<CPF>${CPF}</CPF>`);
    expect(screen.getByText(/O CPF está visível neste PDF/)).toBeInTheDocument();

    await userEvent.click(caixa);
    await waitFor(() => expect(gerar).toHaveBeenCalledTimes(4));
    expect((gerar.mock.calls[3] as unknown as [string])[0]).not.toContain(CPF);
    expect(rede).not.toHaveBeenCalled();
  });

  it("recusa arquivo acima de 5 MiB sem acordar o gerador", async () => {
    const { criar } = geradorFalso();
    renderizarComConsultas(<DanfseNoNavegador criarGerador={criar} />);
    await escolher("<a>" + "x".repeat(TETO_DO_XML_EM_BYTES) + "</a>");
    expect(await screen.findByRole("alert")).toHaveTextContent("5 MiB");
    expect(criar).not.toHaveBeenCalled();
    expect(screen.queryByTitle("DANFSe do arquivo escolhido")).not.toBeInTheDocument();
  });

  it("arquivo que não é XML vira mensagem clara, sem repetir o conteúdo", async () => {
    const { criar } = geradorFalso();
    renderizarComConsultas(<DanfseNoNavegador criarGerador={criar} />);
    await escolher("isto não é xml segredo-123", "foto.xml");
    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("não parece ser um XML");
    expect(alerta).not.toHaveTextContent("segredo-123");
    expect(criar).not.toHaveBeenCalled();
  });

  it("erro do gerador aparece, mantém o campo do arquivo e deixa tentar outro", async () => {
    const { gerar, criar } = geradorFalso(async () => {
      throw new Error("O gerador do DANFSe falhou.");
    });
    renderizarComConsultas(<DanfseNoNavegador criarGerador={criar} />);
    await escolher(XML_SEM_CPF);
    expect(await screen.findByRole("alert")).toHaveTextContent("O gerador do DANFSe falhou.");
    gerar.mockImplementation(async () => new Uint8Array([1]));
    await escolher(XML_SEM_CPF);
    await screen.findByTitle("DANFSe do arquivo escolhido");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
