// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Lote } from "@/shared/contratos/v1-entrada";
import { comPaginacao, erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { ImportarNotas } from "./importar-notas";

const armazenamento = vi.hoisted(() => ({ enviar: vi.fn() }));
vi.mock("../api/armazenamento", () => ({ enviarParaOArmazenamento: armazenamento.enviar }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

beforeEach(() => {
  armazenamento.enviar.mockReset();
  armazenamento.enviar.mockImplementation(
    async (_url: string, arquivo: File, _tipo: string, aoProgredir: (b: number) => void) =>
      aoProgredir(arquivo.size),
  );
});
afterEach(() => vi.unstubAllGlobals());

const lote = (extra: Partial<Lote> = {}): Lote => ({
  id: "l-1",
  origem: "upload",
  situacao: "concluido",
  recebidos: 217,
  lidas: 211,
  duplicadas: 2,
  quarentena: 4,
  quarentenaPorMotivo: { nao_e_nota: 1, cnpj_fora_da_carteira: 3 },
  clientesNovos: 1,
  recebidas: 5,
  erro: null,
  criadoEm: "2026-11-24T13:00:00.000Z",
  concluidoEm: "2026-11-24T13:02:40.000Z",
  ...extra,
});

const base = {
  "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
  "GET /api/v1/lotes": { corpo: comPaginacao([lote({ id: "l-0" })]) },
};

function arquivo(nome: string, conteudo = "<nfe/>") {
  return new File([conteudo], nome);
}

describe("ImportarNotas", () => {
  it("mostra a área de envio e os lotes recentes, e passa no axe", async () => {
    simularApi(base);
    const { container } = renderizarComConsultas(<ImportarNotas />);

    expect(
      await screen.findByRole("heading", { name: "Arraste o ZIP ou os XMLs aqui" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/até 100 MB e 500 arquivos por envio/)).toBeInTheDocument();
    expect(await screen.findByText(/Importação · 24\/11\/2026 10:00/)).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("envia o lote: cria, manda cada arquivo ao Storage, avisa e mostra o resumo", async () => {
    const { pedidos } = simularApi({
      ...base,
      "POST /api/v1/lotes": {
        status: 201,
        corpo: {
          dados: {
            lote: lote({ id: "l-1", situacao: "aguardando_envio", concluidoEm: null }),
            tamanhoMaximo: 104857600,
            envios: [
              {
                nome: "notas.zip",
                url: "https://storage.test/a",
                expiraEm: "2026-11-24T13:10:00Z",
              },
              {
                nome: "nfe-1.xml",
                url: "https://storage.test/b",
                expiraEm: "2026-11-24T13:10:00Z",
              },
            ],
          },
        },
      },
      "POST /api/v1/lotes/l-1/enviado": {
        status: 202,
        corpo: { dados: lote({ situacao: "na_fila", concluidoEm: null }) },
      },
      "GET /api/v1/lotes/l-1": { corpo: { dados: lote() } },
    });
    const usuario = userEvent.setup();
    const { container } = renderizarComConsultas(<ImportarNotas />);

    await usuario.upload(await screen.findByLabelText("Selecionar arquivos"), [
      arquivo("notas.zip", "zzzz"),
      arquivo("nfe-1.xml"),
      arquivo("boleto.pdf"),
    ]);

    expect(await screen.findByText("Lote concluído")).toBeInTheDocument();
    expect(screen.getByText("em 2 min 40 s")).toBeInTheDocument();
    expect(
      pedidos.find((p) => p.metodo === "POST" && p.caminho === "/api/v1/lotes")?.corpo,
    ).toEqual({
      arquivos: [
        { nome: "notas.zip", tipo: "application/zip", tamanho: 4 },
        { nome: "nfe-1.xml", tipo: "text/xml", tamanho: 6 },
      ],
    });
    expect(armazenamento.enviar.mock.calls.map((c) => [c[0], c[2]])).toEqual([
      ["https://storage.test/a", "application/zip"],
      ["https://storage.test/b", "text/xml"],
    ]);
    // O aviso de fim de envio só sai depois de todos os arquivos subirem.
    const ordem = pedidos.map((p) => `${p.metodo} ${p.caminho}`);
    expect(ordem.indexOf("POST /api/v1/lotes/l-1/enviado")).toBeGreaterThan(
      ordem.indexOf("POST /api/v1/lotes"),
    );

    const resumo = screen.getByRole("heading", { name: "Lote concluído" }).parentElement!
      .parentElement!;
    expect(within(resumo).getByText("211")).toBeInTheDocument();
    expect(within(resumo).getByText("notas lidas")).toBeInTheDocument();
    expect(within(resumo).getByText("repetidas, ignoradas")).toBeInTheDocument();
    expect(within(resumo).getByText("3 · CNPJ fora da carteira")).toBeInTheDocument();
    expect(within(resumo).getByText("1 · Não é nota")).toBeInTheDocument();
    expect(within(resumo).getByText("notas recebidas como destinatário")).toBeInTheDocument();
    expect(within(resumo).getByRole("link", { name: "Abrir a quarentena" })).toHaveAttribute(
      "href",
      "/configuracoes/conexoes/quarentena",
    );
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("recusa na hora o que o contrato não aceita, sem chamar a API", async () => {
    const { pedidos } = simularApi(base);
    const usuario = userEvent.setup({ applyAccept: false });
    renderizarComConsultas(<ImportarNotas />);

    await usuario.upload(await screen.findByLabelText("Selecionar arquivos"), [
      arquivo("boleto.pdf"),
    ]);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Escolha um arquivo ZIP ou arquivos XML",
    );
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
  });

  it("mostra o andamento do envio enquanto os arquivos sobem", async () => {
    let liberar: () => void = () => undefined;
    armazenamento.enviar.mockImplementation(
      (_url: string, _arquivo: File, _tipo: string, aoProgredir: (b: number) => void) =>
        new Promise<void>((resolve) => {
          aoProgredir(2);
          liberar = resolve;
        }),
    );
    simularApi({
      ...base,
      "POST /api/v1/lotes": {
        status: 201,
        corpo: {
          dados: {
            lote: lote({ situacao: "aguardando_envio", concluidoEm: null }),
            tamanhoMaximo: 1,
            envios: [
              {
                nome: "nfe-1.xml",
                url: "https://storage.test/b",
                expiraEm: "2026-11-24T13:10:00Z",
              },
            ],
          },
        },
      },
      "POST /api/v1/lotes/l-1/enviado": { status: 202, corpo: { dados: lote() } },
      "GET /api/v1/lotes/l-1": { corpo: { dados: lote() } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ImportarNotas />);

    await usuario.upload(await screen.findByLabelText("Selecionar arquivos"), [
      arquivo("nfe-1.xml"),
    ]);
    expect(await screen.findByText("Enviando 1 arquivo")).toBeInTheDocument();
    const barra = screen.getByRole("progressbar");
    expect(barra).toHaveAttribute("value", "2");
    expect(barra).toHaveAttribute("max", "6");

    liberar();
    expect(await screen.findByText("Lote concluído")).toBeInTheDocument();
  });

  it("falha no Storage pede para começar de novo", async () => {
    armazenamento.enviar.mockRejectedValue(new Error("rede"));
    simularApi({
      ...base,
      "POST /api/v1/lotes": {
        status: 201,
        corpo: {
          dados: {
            lote: lote({ situacao: "aguardando_envio", concluidoEm: null }),
            tamanhoMaximo: 1,
            envios: [
              {
                nome: "nfe-1.xml",
                url: "https://storage.test/b",
                expiraEm: "2026-11-24T13:10:00Z",
              },
            ],
          },
        },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ImportarNotas />);

    await usuario.upload(await screen.findByLabelText("Selecionar arquivos"), [
      arquivo("nfe-1.xml"),
    ]);
    expect(await screen.findByText("O envio não terminou")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Começar de novo" }));
    expect(
      await screen.findByRole("heading", { name: "Arraste o ZIP ou os XMLs aqui" }),
    ).toBeInTheDocument();
  });

  it("erro da API ao criar o lote aparece com o código para o suporte", async () => {
    simularApi({
      ...base,
      "POST /api/v1/lotes": {
        status: 500,
        corpo: {
          erro: { codigo: "ERRO_INTERNO", mensagem: "Algo deu errado.", idRequisicao: "req-9" },
        },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ImportarNotas />);

    await usuario.upload(await screen.findByLabelText("Selecionar arquivos"), [
      arquivo("nfe-1.xml"),
    ]);
    expect(await screen.findByRole("alert")).toHaveTextContent("Código para o suporte: req-9.");
  });

  it("lote que falhou na leitura mostra o motivo", async () => {
    simularApi({
      ...base,
      "GET /api/v1/lotes": {
        corpo: comPaginacao([
          lote({ id: "l-f", situacao: "falhou", erro: "ZIP com arquivos demais." }),
        ]),
      },
      "GET /api/v1/lotes/l-f": {
        corpo: { dados: lote({ id: "l-f", situacao: "falhou", erro: "ZIP com arquivos demais." }) },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ImportarNotas />);

    await usuario.click(await screen.findByRole("button", { name: /Ver o lote de/ }));
    expect(await screen.findByText("ZIP com arquivos demais.")).toBeInTheDocument();
  });

  it("abre o resumo de um lote antigo pela lista", async () => {
    simularApi({
      ...base,
      "GET /api/v1/lotes/l-0": { corpo: { dados: lote({ id: "l-0", lidas: 99 }) } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ImportarNotas />);

    await usuario.click(await screen.findByRole("button", { name: /Ver o lote de/ }));
    expect(await screen.findByText("99")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Enviar outro lote" }));
    expect(
      await screen.findByRole("heading", { name: "Arraste o ZIP ou os XMLs aqui" }),
    ).toBeInTheDocument();
  });

  it("lista vazia e erro na lista têm estados próprios", async () => {
    simularApi({
      ...base,
      "GET /api/v1/lotes": { corpo: comPaginacao([]) },
    });
    const vazio = renderizarComConsultas(<ImportarNotas />);
    expect(await screen.findByText("Nenhum lote ainda")).toBeInTheDocument();
    vazio.unmount();

    simularApi({
      ...base,
      "GET /api/v1/lotes": erroDaApi(500, "ERRO_INTERNO", "Algo deu errado."),
    });
    renderizarComConsultas(<ImportarNotas />);
    expect(await screen.findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("quem só lê acompanha os lotes mas não vê a área de envio", async () => {
    simularApi({
      ...base,
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel: "leitura" }) } },
    });
    renderizarComConsultas(<ImportarNotas />);
    expect(await screen.findByText(/acesso só de leitura/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/Importação · /)).toBeInTheDocument());
    expect(screen.queryByLabelText("Selecionar arquivos")).not.toBeInTheDocument();
  });
});
