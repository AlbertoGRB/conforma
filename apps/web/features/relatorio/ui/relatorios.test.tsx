// @vitest-environment jsdom
import { compor } from "@conforma/dominio/relatorio";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { comPaginacao, erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { clienteExemplo, euExemplo } from "@/shared/testes/exemplos";
import {
  ID_RELATORIO,
  dadosDoRelatorioExemplo,
  relatorioExemplo,
  resumoDe,
} from "@/shared/testes/exemplos-relatorio";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { PaginaDeRelatorios } from "./pagina-de-relatorios";
import { PreviaDoRelatorio } from "./previa-do-relatorio";
import { competenciasParaEscolher, parametrosDaUrl } from "../model/parametros";

const navegacao = vi.hoisted(() => ({ parametros: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(navegacao.parametros),
}));
const baixarMock = vi.hoisted(() => vi.fn());
vi.mock("./abrir-download", () => ({ abrirDownload: baixarMock }));

const HOJE = new Date(2026, 10, 25);
const LISTA = "GET /api/v1/relatorios";
const POST = "POST /api/v1/relatorios";
const DETALHE = `GET /api/v1/relatorios/${ID_RELATORIO}`;

function base(papel: "dono" | "analista" | "leitura" = "dono") {
  return {
    "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel }) } },
    "GET /api/v1/clientes": { corpo: comPaginacao([clienteExemplo]) },
    [LISTA]: { corpo: comPaginacao([]) },
  };
}

function tela() {
  return renderizarComConsultas(<PaginaDeRelatorios hoje={HOJE} intervaloMs={20} />);
}

async function criarRascunho() {
  const usuario = userEvent.setup();
  await screen.findByRole("option", { name: /Distribuidora Ponte Alta/ });
  await usuario.selectOptions(screen.getByLabelText("Cliente"), "c-1");
  await usuario.selectOptions(screen.getByLabelText("Competência"), "2026-10");
  await usuario.click(screen.getByRole("button", { name: "Criar rascunho" }));
  return usuario;
}

beforeEach(() => {
  navegacao.parametros = "";
  baixarMock.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("prévia", () => {
  it("mostra os mesmos textos que compor devolve", () => {
    const dados = dadosDoRelatorioExemplo({
      secoes: ["resumo", "valor_em_jogo", "pendencias", "anexo_de_notas"],
      avisos: ["competencia_em_andamento", "logo_omitido"],
      faltando: [
        {
          tipo: "numeracao",
          modelo: "nfe",
          serie: "1",
          numeroDe: "18201",
          numeroAte: "18201",
          competencia: null,
        },
      ],
      notas: [
        {
          modelo: "nfe",
          numero: "18200",
          serie: "1",
          emitidaEm: "2026-10-03",
          piorSeveridade: "corrigir",
        },
      ],
      placar: { ...dadosDoRelatorioExemplo().placar, simuladas: 4, foraDaReforma: 1 },
    });
    const c = compor(dados);
    const { container } = renderizarComConsultas(<PreviaDoRelatorio dados={dados} />);
    const texto = container.textContent ?? "";

    const esperados = [
      c.cabecalho.escritorio,
      c.cabecalho.titulo,
      c.cabecalho.cliente,
      c.cabecalho.cnpj,
      c.faixa,
      c.placar?.percentual,
      c.placar?.frase,
      c.placar?.comparacao,
      ...c.cartoes.flatMap((x) => [x.rotulo, x.valor]),
      ...c.foraDaConferencia,
      c.valorEmJogo?.principal,
      c.valorEmJogo?.explicacao,
      c.valorEmJogo?.notaSimulada,
      ...(c.pendencias?.itens.flatMap((i) => [
        i.titulo,
        i.comoCorrigir,
        i.severidade,
        i.quantidade,
      ]) ?? []),
      ...(c.faltando?.itens ?? []),
      c.recado?.texto,
      c.recado?.assinatura,
      ...(c.anexo?.linhas.flatMap((l) => [l.numero, l.emitidaEm, l.severidade]) ?? []),
      ...c.avisos,
      ...c.rodape,
    ];
    expect(esperados.filter((e): e is string => typeof e === "string").length).toBeGreaterThan(25);
    for (const e of esperados) if (e) expect(texto).toContain(e);
  });

  it("nunca esconde o que ficou fora da conferência nem mostra severidade só por cor", () => {
    const dados = dadosDoRelatorioExemplo();
    renderizarComConsultas(<PreviaDoRelatorio dados={dados} />);
    expect(screen.getByRole("region", { name: "Fora da conferência" })).toHaveTextContent(
      "3 notas ainda não puderam ser conferidas automaticamente",
    );
    expect(screen.getByText("Risco de recusa da nota")).toBeInTheDocument();
  });

  it("não mostra o percentual como conforme quando nada foi apurado: usa o valor de compor", () => {
    renderizarComConsultas(
      <PreviaDoRelatorio
        dados={dadosDoRelatorioExemplo({
          placar: { ...dadosDoRelatorioExemplo().placar, conformidadeBp: 9999, abertas: 1 },
        })}
      />,
    );
    expect(screen.getByText("99,9%")).toBeInTheDocument();
    expect(screen.queryByText("100,0%")).not.toBeInTheDocument();
  });
});

describe("parâmetros da URL", () => {
  it("aceita clienteId e competência válidos e ignora o resto", () => {
    const id = "9b1d3c6e-1f2a-4b5c-8d7e-0a1b2c3d4e02";
    expect(parametrosDaUrl(new URLSearchParams(`clienteId=${id}&competencia=2026-10`))).toEqual({
      clienteId: id,
      competencia: "2026-10",
    });
    expect(parametrosDaUrl(new URLSearchParams("clienteId=abc&competencia=2026-13"))).toEqual({});
    expect(parametrosDaUrl(new URLSearchParams("competencia=2026-10&x=1"))).toEqual({
      competencia: "2026-10",
    });
  });

  it("abre o formulário já preenchido e a competência fora da lista continua escolhível", async () => {
    navegacao.parametros = "clienteId=c-9&competencia=2024-02";
    simularApi(base());
    tela();
    expect(await screen.findByRole("option", { name: "fevereiro de 2024" })).toBeInTheDocument();
  });

  it("valor inválido é ignorado: abre vazio e não consulta o cliente", async () => {
    navegacao.parametros = "clienteId=lixo&competencia=xx";
    const { pedidos } = simularApi(base());
    tela();
    await screen.findByRole("option", { name: "Escolha o cliente" });
    expect(screen.getByLabelText("Cliente")).toHaveValue("");
    expect(screen.getByLabelText("Competência")).toHaveValue("2026-11");
    expect(pedidos.some((p) => p.caminho.startsWith("/api/v1/clientes/"))).toBe(false);
  });
});

describe("papéis", () => {
  it("leitura não vê a página e nada de relatório é consultado", async () => {
    const { pedidos } = simularApi(base("leitura"));
    const { container } = tela();
    expect(await screen.findByText("Você não tem acesso a esta parte")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Criar rascunho" })).not.toBeInTheDocument();
    expect(pedidos.some((p) => p.caminho.includes("relatorios"))).toBe(false);
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });
});

describe("histórico", () => {
  it("carrega, depois mostra o vazio de verdade", async () => {
    simularApi(base());
    const { container } = tela();
    expect(await screen.findByText("Carregando os relatórios…")).toBeInTheDocument();
    expect(await screen.findByText("Nenhum relatório ainda")).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("mostra o erro e deixa tentar de novo", async () => {
    let falhar = true;
    simularApi({
      ...base(),
      [LISTA]: () =>
        falhar
          ? erroDaApi(500, "ERRO_INTERNO", "Algo deu errado. Tente de novo.")
          : { corpo: comPaginacao([]) },
    });
    tela();
    const alerta = await screen.findByText(/Algo deu errado/);
    expect(alerta).toBeInTheDocument();
    falhar = false;
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Nenhum relatório ainda")).toBeInTheDocument();
  });

  it("lista com situação em texto e só o dono apaga relatório gerado", async () => {
    const pronto = resumoDe(
      relatorioExemplo({ situacao: "pronto", geradoEm: "2026-11-25T16:00:00.000Z" }),
    );
    const falhou = {
      ...resumoDe(relatorioExemplo({ situacao: "falhou" })),
      id: "r-2",
      motivoFalha: "armazenamento" as const,
    };
    simularApi({ ...base("analista"), [LISTA]: { corpo: comPaginacao([pronto, falhou]) } });
    tela();
    expect(await screen.findByText("Pronto")).toBeInTheDocument();
    expect(screen.getByText("Falhou")).toBeInTheDocument();
    expect(screen.getByText("Não foi possível guardar o PDF.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apagar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Baixar" })).toBeInTheDocument();
  });

  it("baixa pela URL assinada", async () => {
    const pronto = resumoDe(relatorioExemplo({ situacao: "pronto" }));
    simularApi({
      ...base(),
      [LISTA]: { corpo: comPaginacao([pronto]) },
      [`GET /api/v1/relatorios/${ID_RELATORIO}/pdf`]: {
        corpo: {
          dados: { url: "https://armazenamento.test/a.pdf", expiraEm: "x", nomeDoArquivo: "a.pdf" },
        },
      },
    });
    tela();
    await userEvent.click(await screen.findByRole("button", { name: "Baixar" }));
    await waitFor(() =>
      expect(baixarMock).toHaveBeenCalledWith("https://armazenamento.test/a.pdf"),
    );
  });
});

describe("criar, revisar e gerar", () => {
  it("cria o rascunho, mostra a prévia e a origem do recado", async () => {
    const { pedidos } = simularApi({
      ...base(),
      [POST]: { status: 201, corpo: { dados: relatorioExemplo() } },
      [DETALHE]: { corpo: { dados: relatorioExemplo() } },
    });
    const { container } = tela();
    await criarRascunho();

    const previa = await screen.findByRole("article", { name: "Prévia do relatório" });
    expect(within(previa).getByText("86,2%")).toBeInTheDocument();
    expect(screen.getByLabelText(/Recado \(Texto sugerido\)/)).toHaveValue(
      "Segue o resumo do mês.",
    );
    expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({
      clienteId: "c-1",
      competencia: "2026-10",
      linguagem: "dono",
      secoes: ["resumo", "valor_em_jogo", "pendencias"],
    });
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("avisa quando já existia rascunho (200)", async () => {
    simularApi({
      ...base(),
      [POST]: { status: 200, corpo: { dados: relatorioExemplo() } },
      [DETALHE]: { corpo: { dados: relatorioExemplo() } },
    });
    tela();
    await criarRascunho();
    expect(await screen.findByText(/Já havia um rascunho/)).toBeInTheDocument();
  });

  it("mostra Texto padrão quando o recado veio da reserva", async () => {
    const r = relatorioExemplo({ recadoOrigem: "reserva" });
    simularApi({
      ...base(),
      [POST]: { status: 201, corpo: { dados: r } },
      [DETALHE]: { corpo: { dados: r } },
    });
    tela();
    await criarRascunho();
    expect(await screen.findByLabelText(/Recado \(Texto padrão\)/)).toBeInTheDocument();
  });

  it("editar o recado vira 'editado' e a prévia acompanha; gerar exige salvar e revisar", async () => {
    let atual = relatorioExemplo();
    const { pedidos } = simularApi({
      ...base(),
      [POST]: { status: 201, corpo: { dados: atual } },
      [DETALHE]: () => ({ corpo: { dados: atual } }),
      [`PATCH /api/v1/relatorios/${ID_RELATORIO}`]: (p) => {
        const texto = (p.corpo as { recado: string }).recado;
        atual = relatorioExemplo({
          recado: texto,
          recadoOrigem: "editado",
          dados: dadosDoRelatorioExemplo({ recado: { texto, origem: "editado" } }),
        });
        return { corpo: { dados: atual } };
      },
    });
    tela();
    const usuario = await criarRascunho();

    const campo = await screen.findByRole("textbox", { name: /^Recado/ });
    const gerar = screen.getByRole("button", { name: "Gerar PDF" });
    expect(gerar).toBeDisabled();

    await usuario.clear(campo);
    await usuario.type(campo, "Texto novo");
    await usuario.click(screen.getByRole("checkbox", { name: "Revisei o relatório e o recado" }));
    expect(gerar).toBeDisabled();
    expect(screen.getByText("Salve o recado antes de gerar o PDF.")).toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Salvar recado" }));
    expect(await screen.findByLabelText("Recado (editado)")).toHaveValue("Texto novo");
    expect(within(screen.getByRole("article")).getByText("Texto novo")).toBeInTheDocument();
    expect(pedidos.find((p) => p.metodo === "PATCH")?.corpo).toEqual({ recado: "Texto novo" });
    await waitFor(() => expect(screen.getByRole("button", { name: "Gerar PDF" })).toBeEnabled());
  });

  it("recado com dado pessoal é recusado com frase própria", async () => {
    simularApi({
      ...base(),
      [POST]: { status: 201, corpo: { dados: relatorioExemplo() } },
      [DETALHE]: { corpo: { dados: relatorioExemplo() } },
      [`PATCH /api/v1/relatorios/${ID_RELATORIO}`]: erroDaApi(422, "REGRA_DE_NEGOCIO", "x", [
        { campo: "recado", codigo: "RECADO_COM_DADO_PESSOAL" },
      ]),
    });
    tela();
    const usuario = await criarRascunho();
    await usuario.type(await screen.findByRole("textbox", { name: /^Recado/ }), " mais");
    await usuario.click(screen.getByRole("button", { name: "Salvar recado" }));
    expect(await screen.findByText(/CPF, e-mail ou telefone/)).toBeInTheDocument();
  });

  it("gerar anuncia fila, geração e pronto numa região viva, e baixa", async () => {
    let chamadas = 0;
    let gerado = false;
    const { pedidos } = simularApi({
      ...base(),
      [POST]: { status: 201, corpo: { dados: relatorioExemplo() } },
      [DETALHE]: () => {
        if (!gerado) return { corpo: { dados: relatorioExemplo() } };
        chamadas += 1;
        const situacao = chamadas < 2 ? "na_fila" : chamadas < 4 ? "gerando" : "pronto";
        return { corpo: { dados: relatorioExemplo({ situacao }) } };
      },
      [`POST /api/v1/relatorios/${ID_RELATORIO}/gerar`]: () => {
        gerado = true;
        return {
          status: 202,
          corpo: { dados: resumoDe(relatorioExemplo({ situacao: "na_fila" })) },
        };
      },
      [`GET /api/v1/relatorios/${ID_RELATORIO}/pdf`]: {
        corpo: {
          dados: { url: "https://armazenamento.test/b.pdf", expiraEm: "x", nomeDoArquivo: "b.pdf" },
        },
      },
    });
    tela();
    const usuario = await criarRascunho();
    await usuario.click(
      await screen.findByRole("checkbox", { name: "Revisei o relatório e o recado" }),
    );
    await usuario.click(screen.getByRole("button", { name: "Gerar PDF" }));

    const regiao = (await screen.findByText(/Gerando o PDF…|Na fila para gerar/)).closest(
      "[aria-live]",
    );
    expect(regiao).toHaveAttribute("aria-live", "polite");
    expect(pedidos.find((p) => p.caminho.endsWith("/gerar"))?.corpo).toEqual({
      recadoRevisado: true,
    });

    await waitFor(() =>
      expect(screen.getByText(/Pronto\. O PDF está disponível/)).toBeInTheDocument(),
    );
    await usuario.click(screen.getByRole("button", { name: "Baixar o PDF" }));
    await waitFor(() =>
      expect(baixarMock).toHaveBeenCalledWith("https://armazenamento.test/b.pdf"),
    );
  });

  it("relatório que falhou explica e manda criar outro rascunho", async () => {
    const falhou = relatorioExemplo({ situacao: "falhou", motivoFalha: "tempo_esgotado" });
    simularApi({
      ...base(),
      [POST]: { status: 201, corpo: { dados: falhou } },
      [DETALHE]: { corpo: { dados: falhou } },
    });
    tela();
    await criarRascunho();
    expect(await screen.findByText(/A geração demorou mais que o esperado/)).toBeInTheDocument();
    expect(screen.getByText(/crie outro rascunho/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Gerar PDF" })).not.toBeInTheDocument();
  });
});

describe("recusas do servidor, uma frase para cada código", () => {
  async function recusar(codigo: string, campo = "x") {
    simularApi({
      ...base(),
      [POST]: erroDaApi(422, "REGRA_DE_NEGOCIO", "mensagem do servidor", [{ campo, codigo }]),
    });
    tela();
    await criarRascunho();
    return screen.findByRole("alert");
  }

  it("ANALISE_EM_ANDAMENTO diz quantas notas e sugere tentar daqui a pouco", async () => {
    const alerta = await recusar("ANALISE_EM_ANDAMENTO", "12");
    expect(alerta).toHaveTextContent("12 notas ainda estão sendo analisadas");
    expect(alerta).toHaveTextContent("tente de novo daqui a pouco");
  });

  it.each([
    ["SEM_NOTAS_CONFERIDAS", /nenhuma nota conferida/],
    ["COMPETENCIA_FUTURA", /ainda não começou/],
    ["CLIENTE_INATIVO", /pausado ou arquivado/],
    ["RASCUNHO_VENCIDO", /venceu/],
    ["SITUACAO_INVALIDA", /não está no estado certo/],
    ["CONTA_SUSPENSA", /só para leitura/],
  ])("%s", async (codigo, frase) => {
    const alerta = await recusar(codigo);
    expect(alerta).toHaveTextContent(frase);
    expect(alerta).not.toHaveTextContent("mensagem do servidor");
  });

  it("429 pede para tentar de novo em instantes", async () => {
    simularApi({ ...base(), [POST]: erroDaApi(429, "LIMITE", "x") });
    tela();
    await criarRascunho();
    expect(await screen.findByRole("alert")).toHaveTextContent("Muitas tentativas");
  });
});

describe("clientes na escolha", () => {
  it("sem cliente ativo: vazio de verdade", async () => {
    simularApi({ ...base(), "GET /api/v1/clientes": { corpo: comPaginacao([]) } });
    tela();
    expect(await screen.findByText(/Nenhum cliente ativo cadastrado/)).toBeInTheDocument();
  });

  it("busca sem resultado: vazio por filtro", async () => {
    simularApi({
      ...base(),
      "GET /api/v1/clientes": { corpo: comPaginacao([]) },
    });
    tela();
    await userEvent.type(await screen.findByLabelText("Buscar cliente"), "zzz");
    expect(
      await screen.findByText(/Nenhum cliente ativo com esse nome ou CNPJ/),
    ).toBeInTheDocument();
  });

  it("cliente não escolhido gera erro no campo", async () => {
    simularApi(base());
    tela();
    await screen.findByRole("option", { name: /Distribuidora Ponte Alta/ });
    await userEvent.click(screen.getByRole("button", { name: "Criar rascunho" }));
    const campo = screen.getByLabelText("Cliente");
    expect(campo).toHaveAccessibleDescription("Escolha o cliente.");
  });
});

describe("mês do fechamento (spec 021)", () => {
  it("o formulário abre no mês do fechamento, e o selo leva ao mês corrente", async () => {
    simularApi(base());
    const usuario = userEvent.setup();
    renderizarComConsultas(
      <PaginaDeRelatorios hoje={new Date("2026-12-04T15:00:00Z")} intervaloMs={20} />,
    );
    expect(await screen.findByText("Fechamento de novembro")).toBeInTheDocument();
    expect(screen.getByLabelText("Competência")).toHaveValue("2026-11");
    await usuario.click(screen.getByRole("button", { name: "Ver dezembro, em andamento" }));
    expect(screen.getByLabelText("Competência")).toHaveValue("2026-12");
  });

  it("conta os meses no fuso de Brasília, não no relógio do navegador", () => {
    vi.stubEnv("TZ", "Asia/Tokyo");
    try {
      // 30/11 às 13h de Brasília; em Tóquio já é 01/12.
      expect(competenciasParaEscolher(new Date("2026-11-30T16:00:00Z"), 2)).toEqual([
        "2026-11",
        "2026-10",
      ]);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
