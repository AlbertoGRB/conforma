// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RespostaDaBusca } from "@/shared/contratos/v1-ferramentas";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { ConsultaDeClassificacao } from "./consulta-de-classificacao";

const ROTA = "GET /api/v1/publico/classificacoes";

const VERSAO = {
  versaoApp: "1.7.2",
  versaoDb: "V0073",
  dataVersaoDb: "2026-11-09",
  dataReferencia: "2026-12-03",
  copiadaEm: "2026-12-03T07:00:00.000Z",
};

const CLASSE = {
  codigo: "011001",
  cst: "011",
  cstDescricao: "Tributação com alíquotas uniformes reduzidas",
  descricao: "Planos de assistência funerária.",
  tipoAliquota: "Uniforme nacional (referência)",
  nomenclatura: "NBS",
  tratamento: "Tributação com alíquotas uniformes reduzidas em 60%",
  reducaoCbs: 60,
  reducaoIbsUf: 60,
  reducaoIbsMun: 60,
  documentos: ["NF-e", "NFS-e"],
  atualizadaEm: "2026-10-01",
  fundamentacao: [{ texto: "Art. 148 da LC 214", textoCurto: "Art. 148", referencia: "Livro I" }],
  todasNbs: false,
};

const vazia: RespostaDaBusca = {
  versao: VERSAO,
  classificacoes: [],
  ncms: [],
  nbs: [],
  cortou: false,
};

afterEach(() => vi.unstubAllGlobals());

async function buscar(texto: string) {
  await userEvent.type(screen.getByLabelText("Código ou palavra"), texto);
  await userEvent.click(screen.getByRole("button", { name: "Buscar" }));
}

describe("ConsultaDeClassificacao", () => {
  it("explica o que dá para digitar e não chama a API antes da busca", () => {
    const { pedidos } = simularApi({});
    renderizarComConsultas(<ConsultaDeClassificacao />);
    expect(screen.getByRole("heading", { name: "Consulta de classificação" })).toBeInTheDocument();
    expect(screen.getByText(/cClassTrib, CST, NCM, NBS/)).toBeInTheDocument();
    expect(pedidos).toHaveLength(0);
  });

  it("mostra cClassTrib, descrição, CST, reduções, tipo, documentos, vigência e fundamentação", async () => {
    const { pedidos } = simularApi({
      [ROTA]: { corpo: { dados: { ...vazia, classificacoes: [CLASSE] } } },
    });
    const { container } = renderizarComConsultas(<ConsultaDeClassificacao />);
    await buscar("011001");

    const cartao = await screen.findByRole("article", { name: /011001/ });
    expect(pedidos[0]?.consulta.get("busca")).toBe("011001");
    const dentro = within(cartao);
    expect(dentro.getByText("Planos de assistência funerária.")).toBeInTheDocument();
    expect(
      dentro.getByText("011 · Tributação com alíquotas uniformes reduzidas"),
    ).toBeInTheDocument();
    expect(dentro.getByText("Redução da CBS").nextSibling).toHaveTextContent("60,00%");
    expect(dentro.getByText("Redução do IBS").nextSibling).toHaveTextContent(
      "Estado 60,00% · Município 60,00%",
    );
    expect(dentro.getByText("Tipo de alíquota").nextSibling).toHaveTextContent(
      "Uniforme nacional (referência)",
    );
    expect(dentro.getByText("Vale em").nextSibling).toHaveTextContent("NF-e, NFS-e");
    expect(dentro.getByText("Atualizada em").nextSibling).toHaveTextContent("01/10/2026");
    expect(dentro.getByText("Art. 148")).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("diz de qual versão do motor vieram as tabelas", async () => {
    simularApi({ [ROTA]: { corpo: { dados: { ...vazia, classificacoes: [CLASSE] } } } });
    renderizarComConsultas(<ConsultaDeClassificacao />);
    await buscar("011001");
    const versao = await screen.findByText(/versão V0073/);
    expect(versao).toHaveTextContent("motor da Receita");
    expect(versao).toHaveTextContent("09/11/2026");
    expect(versao).toHaveTextContent("03/12/2026");
  });

  it("busca com menos de 2 caracteres é recusada na tela, sem chamar a API", async () => {
    const { pedidos } = simularApi({});
    renderizarComConsultas(<ConsultaDeClassificacao />);
    await buscar("a");
    expect(await screen.findByText("Digite pelo menos 2 caracteres.")).toBeInTheDocument();
    expect(pedidos).toHaveLength(0);
  });

  it("sem resultado diz que não achou e sugere o que tentar", async () => {
    simularApi({ [ROTA]: { corpo: { dados: vazia } } });
    renderizarComConsultas(<ConsultaDeClassificacao />);
    await buscar("zzzz");
    expect(await screen.findByText("Nada encontrado")).toBeInTheDocument();
    expect(screen.getByText(/Tente outro código/)).toBeInTheDocument();
  });

  it("NCM mostra a descrição do NCM; NBS permite ver as classificações dela", async () => {
    const { pedidos } = simularApi({
      [ROTA]: (p) =>
        p.consulta.get("busca") === "101011100"
          ? { corpo: { dados: { ...vazia, classificacoes: [CLASSE], nbs: [] } } }
          : {
              corpo: {
                dados: {
                  ...vazia,
                  ncms: [{ ncm: "22030000", descricao: "Bebidas não alcoólicas" }],
                  nbs: [{ nbs: "101011100", descricao: "Construção de edificações" }],
                },
              },
            },
    });
    renderizarComConsultas(<ConsultaDeClassificacao />);
    await buscar("construcao");
    expect(await screen.findByText("Bebidas não alcoólicas")).toBeInTheDocument();
    expect(screen.getByText("2203.00.00")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Ver classificações da NBS 1.0101.11.00" }),
    );
    expect(await screen.findByRole("article", { name: /011001/ })).toBeInTheDocument();
    expect(pedidos.at(-1)?.consulta.get("busca")).toBe("101011100");
    expect(screen.getByLabelText("Código ou palavra")).toHaveValue("101011100");
  });

  it("avisa quando o resultado foi cortado em 50", async () => {
    simularApi({
      [ROTA]: { corpo: { dados: { ...vazia, classificacoes: [CLASSE], cortou: true } } },
    });
    renderizarComConsultas(<ConsultaDeClassificacao />);
    await buscar("tributacao");
    expect(await screen.findByText(/Mostrando as 50 primeiras/)).toBeInTheDocument();
  });

  it("antes da primeira cópia avisa que as tabelas ainda não chegaram", async () => {
    simularApi({ [ROTA]: { corpo: { dados: { ...vazia, versao: null } } } });
    renderizarComConsultas(<ConsultaDeClassificacao />);
    await buscar("011001");
    expect(await screen.findByText(/ainda não foram copiadas/)).toBeInTheDocument();
  });

  it("passou do limite: mensagem de espera e botão para tentar de novo", async () => {
    simularApi({
      [ROTA]: erroDaApi(429, "LIMITE", "Muitas tentativas. Tente de novo em instantes."),
    });
    renderizarComConsultas(<ConsultaDeClassificacao />);
    await buscar("011001");
    expect(await screen.findByRole("alert")).toHaveTextContent("Muitas tentativas");
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });
});
