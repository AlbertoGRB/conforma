// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { comPaginacao, erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import {
  clienteExemplo,
  contatoExemplo,
  ID_RAFAEL,
  equipeExemplo,
  euExemplo,
} from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { ContatosDoCliente } from "./contatos-do-cliente";
import { DetalheDoCliente } from "./detalhe-do-cliente";
import { NovoCliente } from "./novo-cliente";

const navegar = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  parametros: "",
}));
vi.mock("next/navigation", () => ({
  useRouter: () => navegar,
  usePathname: () => "/clientes",
  useSearchParams: () => new URLSearchParams(navegar.parametros),
}));

const base = {
  "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
  "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } },
};

beforeEach(() => {
  navegar.parametros = "";
  navegar.replace.mockReset();
  navegar.push.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("NovoCliente", () => {
  it("passa no axe", async () => {
    simularApi(base);
    const { container } = renderizarComConsultas(<NovoCliente />);
    expect(await screen.findByLabelText("CNPJ")).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("leitura vê o aviso de falta de acesso", async () => {
    simularApi({
      ...base,
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel: "leitura" }) } },
    });
    renderizarComConsultas(<NovoCliente />);
    expect(await screen.findByText("Você não tem acesso a esta parte")).toBeInTheDocument();
  });
});

describe("DetalheDoCliente", () => {
  const rotas = {
    ...base,
    "GET /api/v1/clientes/c-1": { corpo: { dados: clienteExemplo } },
    "GET /api/v1/clientes/c-1/contatos": { corpo: { dados: [contatoExemplo] } },
    "GET /api/v1/notas": { corpo: comPaginacao([]) },
  };

  it("abas Cadastro e Contatos, sem violações", async () => {
    simularApi(rotas);
    const usuario = userEvent.setup();
    const { container } = renderizarComConsultas(<DetalheDoCliente id="c-1" />);

    expect(
      await screen.findByRole("heading", { name: "Distribuidora Ponte Alta Ltda" }),
    ).toBeInTheDocument();
    await usuario.click(screen.getByRole("tab", { name: "Cadastro" }));
    expect(screen.getByLabelText("Razão social")).toHaveValue("Distribuidora Ponte Alta Ltda");
    expect(screen.getByLabelText("CNPJ")).toHaveAttribute("readonly");
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);

    await usuario.click(screen.getByRole("tab", { name: "Contatos" }));
    expect(await screen.findByText("Paula Teixeira")).toBeInTheDocument();
    expect(screen.getByText("(11) 91234-5678")).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);

    await usuario.click(screen.getByRole("tab", { name: "Notas" }));
    expect(await screen.findByText("Nenhuma nota neste mês")).toBeInTheDocument();
  });

  it("no fechamento abre no mês anterior, e o link do selo passa ao mês corrente", async () => {
    simularApi(rotas);
    const usuario = userEvent.setup();
    renderizarComConsultas(<DetalheDoCliente id="c-1" agora={new Date("2026-12-04T15:00:00Z")} />);
    expect(await screen.findByText("Fechamento de novembro")).toBeInTheDocument();
    expect(screen.getByLabelText("Período")).toHaveValue("2026-11");
    await usuario.click(screen.getByRole("button", { name: "Ver dezembro, em andamento" }));
    expect(screen.getByLabelText("Período")).toHaveValue("2026-12");
    expect(screen.queryByText(/Fechamento de/)).not.toBeInTheDocument();
  });

  it("cliente que não existe mostra o estado de não encontrado", async () => {
    simularApi({
      ...base,
      "GET /api/v1/clientes/c-9": erroDaApi(404, "NAO_ENCONTRADO", "Não achei."),
    });
    renderizarComConsultas(<DetalheDoCliente id="c-9" />);
    expect(await screen.findByText("Não achamos esse cliente")).toBeInTheDocument();
  });

  it("só o dono vê o botão de excluir", async () => {
    simularApi({
      ...rotas,
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel: "analista" }) } },
    });
    renderizarComConsultas(<DetalheDoCliente id="c-1" />);
    await screen.findByRole("heading", { name: "Distribuidora Ponte Alta Ltda" });
    expect(screen.queryByRole("button", { name: "Excluir cliente" })).not.toBeInTheDocument();
  });

  it("salvar o cadastro manda só o que o contrato aceita", async () => {
    const { pedidos } = simularApi({
      ...rotas,
      "PATCH /api/v1/clientes/c-1": {
        corpo: { dados: { ...clienteExemplo, situacao: "pausado" } },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<DetalheDoCliente id="c-1" abaInicial="cadastro" />);
    await screen.findByLabelText("Razão social");

    await usuario.selectOptions(screen.getByLabelText("Situação"), "pausado");
    await usuario.click(screen.getByRole("button", { name: "Salvar alterações" }));

    expect(await screen.findByText("Alterações salvas")).toBeInTheDocument();
    expect(pedidos.find((p) => p.metodo === "PATCH")?.corpo).toEqual({
      razaoSocial: "Distribuidora Ponte Alta Ltda",
      nomeFantasia: "Ponte Alta",
      enquadramento: "lucro_presumido",
      uf: "MG",
      municipioIbge: "3127107",
      situacaoCadastral: "Ativa",
      responsavelId: ID_RAFAEL,
      situacao: "pausado",
    });
  });
});

describe("ContatosDoCliente", () => {
  it("vazio de verdade convida a adicionar", async () => {
    simularApi({ "GET /api/v1/clientes/c-1/contatos": { corpo: { dados: [] } } });
    renderizarComConsultas(<ContatosDoCliente clienteId="c-1" podeEditar />);
    expect(await screen.findByText("Nenhum contato ainda")).toBeInTheDocument();
  });

  it("telefone digitado com máscara vai em E.164", async () => {
    const { pedidos } = simularApi({
      "GET /api/v1/clientes/c-1/contatos": { corpo: { dados: [] } },
      "POST /api/v1/clientes/c-1/contatos": { status: 201, corpo: { dados: contatoExemplo } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ContatosDoCliente clienteId="c-1" podeEditar />);

    await screen.findByText("Nenhum contato ainda");
    await usuario.click(screen.getAllByRole("button", { name: "Adicionar contato" })[0]!);
    const formulario = screen.getByRole("form", { name: "Novo contato" });
    await usuario.type(within(formulario).getByLabelText("Nome do contato"), "Paula Teixeira");
    await usuario.type(within(formulario).getByLabelText("Telefone"), "(11) 91234-5678");
    await usuario.click(within(formulario).getByRole("button", { name: "Adicionar contato" }));

    await waitFor(() => expect(pedidos.some((p) => p.metodo === "POST")).toBe(true));
    expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({
      nome: "Paula Teixeira",
      telefone: "+5511912345678",
      recebeAvisos: true,
    });
  });

  it("erro de campo do envelope aparece no telefone", async () => {
    simularApi({
      "GET /api/v1/clientes/c-1/contatos": { corpo: { dados: [] } },
      "POST /api/v1/clientes/c-1/contatos": erroDaApi(400, "VALIDACAO", "Confira.", [
        { campo: "telefone", codigo: "invalid_format" },
      ]),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ContatosDoCliente clienteId="c-1" podeEditar />);

    await screen.findByText("Nenhum contato ainda");
    await usuario.click(screen.getAllByRole("button", { name: "Adicionar contato" })[0]!);
    const formulario = screen.getByRole("form", { name: "Novo contato" });
    await usuario.type(within(formulario).getByLabelText("Nome do contato"), "Paula");
    await usuario.type(within(formulario).getByLabelText("Telefone"), "11912345678");
    await usuario.click(within(formulario).getByRole("button", { name: "Adicionar contato" }));

    expect(await screen.findByText("Telefone inválido. Use o DDD e o número.")).toBeInTheDocument();
  });
});
