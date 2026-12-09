// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ROTAS_V1_ENTRADA } from "@/shared/contratos/v1-entrada";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { PaginaDeEnvio } from "./pagina-de-envio";

const verificacao = vi.hoisted(() => ({ token: "token-de-teste" as string | null, montagens: 0 }));
vi.mock("@/shared/ui/turnstile", async () => {
  const { useEffect } = await import("react");
  return {
    Turnstile: ({ aoMudar }: { aoMudar: (token: string | null) => void }) => {
      useEffect(() => {
        verificacao.montagens += 1;
        aoMudar(verificacao.token);
      }, [aoMudar]);
      return null;
    },
  };
});

beforeEach(() => {
  verificacao.token = "token-de-teste";
  verificacao.montagens = 0;
});
afterEach(() => vi.unstubAllGlobals());

const TOKEN = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ".slice(0, 43);
const ROTA = ROTAS_V1_ENTRADA.envioPublico(TOKEN);
const pagina = {
  escritorio: { nome: "Contábil Aurora", logoUrl: null },
  validoAte: "2026-12-04T12:00:00.000Z",
};

function xml(nome: string, tamanho = 8) {
  const f = new File(["<nfe/>"], nome);
  Object.defineProperty(f, "size", { value: tamanho });
  return f;
}

describe("PaginaDeEnvio", () => {
  it("mostra o escritório, a validade e o campo de envio, e passa no axe", async () => {
    simularApi({ [`GET ${ROTA}`]: { corpo: { dados: pagina } } });
    const { container } = renderizarComConsultas(<PaginaDeEnvio token={TOKEN} />);

    expect(
      await screen.findByRole("heading", { name: "Envie as suas notas fiscais" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Contábil Aurora/).length).toBeGreaterThan(0);
    expect(screen.getByText(/vale até 04\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByText(/até 20 MB/)).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container, { paginaInteira: true })).toEqual([]);
  });

  it("manda o token do Turnstile no cabeçalho e só os arquivos no multipart, e agradece", async () => {
    const { pedidos } = simularApi({
      [`GET ${ROTA}`]: { corpo: { dados: pagina } },
      [`POST ${ROTA}`]: { status: 202, corpo: { dados: { recebidos: 2 } } },
    });
    const usuario = userEvent.setup();
    const { container } = renderizarComConsultas(<PaginaDeEnvio token={TOKEN} />);

    await usuario.upload(await screen.findByLabelText("Escolher arquivos"), [
      xml("nfe-1.xml"),
      xml("notas.zip"),
    ]);
    expect(screen.getByText("2 arquivos escolhidos", { exact: false })).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Enviar as notas" }));

    expect(await screen.findByText("Recebemos 2 arquivos")).toBeInTheDocument();
    const envio = pedidos.find((p) => p.metodo === "POST")!;
    expect(envio.cabecalhos.get("x-turnstile")).toBe("token-de-teste");
    const corpo = envio.corpo as FormData;
    expect(corpo.get("tokenTurnstile")).toBeNull();
    expect(corpo.getAll("arquivos").map((f) => (f as File).name)).toEqual([
      "nfe-1.xml",
      "notas.zip",
    ]);
    expect(await violacoesDeAcessibilidade(container, { paginaInteira: true })).toEqual([]);

    await usuario.click(screen.getByRole("button", { name: "Mandar mais arquivos" }));
    expect(await screen.findByLabelText("Escolher arquivos")).toBeInTheDocument();
  });

  it("guarda o arquivo escolhido mesmo quando o navegador esvazia a lista ao limpar o campo", async () => {
    simularApi({ [`GET ${ROTA}`]: { corpo: { dados: pagina } } });
    renderizarComConsultas(<PaginaDeEnvio token={TOKEN} />);

    const campo = await screen.findByLabelText("Escolher arquivos");
    // No Chrome a lista do campo é viva: zerar o valor esvazia a mesma lista que o evento entregou.
    const viva = { 0: xml("nfe-1.xml"), length: 1 } as unknown as FileList;
    Object.defineProperty(campo, "files", { value: viva, configurable: true });
    Object.defineProperty(campo, "value", {
      configurable: true,
      get: () => "",
      set: () => {
        delete (viva as unknown as Record<number, File>)[0];
        (viva as unknown as { length: number }).length = 0;
      },
    });
    fireEvent.change(campo);

    expect(await screen.findByText(/1 arquivo escolhido/)).toBeInTheDocument();
    expect(screen.getByText("nfe-1.xml")).toBeInTheDocument();
  });

  it("não deixa enviar sem a verificação anti-robô", async () => {
    verificacao.token = null;
    simularApi({ [`GET ${ROTA}`]: { corpo: { dados: pagina } } });
    const usuario = userEvent.setup();
    renderizarComConsultas(<PaginaDeEnvio token={TOKEN} />);

    await usuario.upload(await screen.findByLabelText("Escolher arquivos"), [xml("nfe-1.xml")]);
    expect(screen.getByRole("button", { name: "Enviar as notas" })).toBeDisabled();
  });

  it("avisa de arquivo que não é xml nem zip, e de total acima de 20 MB", async () => {
    simularApi({ [`GET ${ROTA}`]: { corpo: { dados: pagina } } });
    const usuario = userEvent.setup({ applyAccept: false });
    renderizarComConsultas(<PaginaDeEnvio token={TOKEN} />);

    const campo = await screen.findByLabelText("Escolher arquivos");
    await usuario.upload(campo, [xml("boleto.pdf")]);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Só aceitamos arquivos .xml ou .zip",
    );
    expect(screen.getByRole("button", { name: "Enviar as notas" })).toBeDisabled();

    await usuario.click(screen.getByRole("button", { name: "Tirar boleto.pdf da lista" }));
    await usuario.upload(campo, [xml("grande.zip", 21 * 1024 * 1024)]);
    expect(await screen.findByRole("alert")).toHaveTextContent("até 20 MB");
  });

  it("link vencido, revogado ou inexistente mostra a mesma mensagem neutra", async () => {
    for (const status of [404, 410]) {
      simularApi({
        [`GET ${ROTA}`]: erroDaApi(status, "NAO_ENCONTRADO", "Link indisponível."),
      });
      const tela = renderizarComConsultas(<PaginaDeEnvio token={TOKEN} />);
      expect(
        await screen.findByRole("heading", { name: "Este link não está disponível" }),
      ).toBeInTheDocument();
      expect(screen.queryByLabelText("Escolher arquivos")).not.toBeInTheDocument();
      expect(screen.getByText(/Ele pode ter vencido ou sido cancelado/)).toBeInTheDocument();
      tela.unmount();
    }
  });

  it("falha de rede ao abrir deixa tentar de novo", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("rede")));
    renderizarComConsultas(<PaginaDeEnvio token={TOKEN} />);
    expect(
      await screen.findByRole("button", { name: "Tentar de novo" }, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Não conseguimos falar com o Conforma");
  });

  it("erro no envio mostra a mensagem, mantém os arquivos e renova a verificação", async () => {
    simularApi({
      [`GET ${ROTA}`]: { corpo: { dados: pagina } },
      [`POST ${ROTA}`]: erroDaApi(
        400,
        "VALIDACAO",
        "A verificação anti-robô falhou. Tente de novo.",
      ),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<PaginaDeEnvio token={TOKEN} />);

    await usuario.upload(await screen.findByLabelText("Escolher arquivos"), [xml("nfe-1.xml")]);
    const antes = verificacao.montagens;
    await usuario.click(screen.getByRole("button", { name: "Enviar as notas" }));

    expect(
      await screen.findByText("A verificação anti-robô falhou. Tente de novo."),
    ).toBeInTheDocument();
    expect(screen.getByText("nfe-1.xml", { exact: false })).toBeInTheDocument();
    await waitFor(() => expect(verificacao.montagens).toBeGreaterThan(antes));
  });

  it("se o link vencer no meio do envio, cai na mensagem neutra", async () => {
    simularApi({
      [`GET ${ROTA}`]: { corpo: { dados: pagina } },
      [`POST ${ROTA}`]: erroDaApi(404, "NAO_ENCONTRADO", "Link indisponível."),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<PaginaDeEnvio token={TOKEN} />);

    await usuario.upload(await screen.findByLabelText("Escolher arquivos"), [xml("nfe-1.xml")]);
    await usuario.click(screen.getByRole("button", { name: "Enviar as notas" }));
    expect(
      await screen.findByRole("heading", { name: "Este link não está disponível" }),
    ).toBeInTheDocument();
  });
});
