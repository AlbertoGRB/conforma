// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cnpjValido } from "@conforma/dominio/cnpj";
import type { ConsultaCnpj } from "@/shared/contratos/v1";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import {
  CNPJ_ALFANUMERICO,
  CNPJ_VALIDO,
  clienteExemplo,
  equipeExemplo,
} from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { FormularioCliente } from "./formulario-cliente";

const encontrada: ConsultaCnpj = {
  disponivel: true,
  empresa: {
    cnpj: CNPJ_VALIDO,
    razaoSocial: "Distribuidora Ponte Alta Ltda",
    nomeFantasia: "Ponte Alta",
    uf: "MG",
    municipioIbge: "3127107",
    situacaoCadastral: "Ativa",
    regime: "simples",
    fonte: "brasilapi",
    consultadoEm: "2026-11-24T12:00:00.000Z",
  },
};

afterEach(() => vi.unstubAllGlobals());

describe("exemplos de CNPJ", () => {
  it("são válidos para o domínio", () => {
    expect(cnpjValido(CNPJ_VALIDO)).toBe(true);
    expect(cnpjValido(CNPJ_ALFANUMERICO)).toBe(true);
  });
});

describe("FormularioCliente: cadastro pelo CNPJ", () => {
  const equipe = { "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } } };

  it("preenche os campos ao digitar um CNPJ válido", async () => {
    const { pedidos } = simularApi({
      ...equipe,
      [`GET /api/v1/cnpj/${CNPJ_VALIDO}`]: { corpo: { dados: encontrada } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCliente aoSalvar={vi.fn()} />);

    await usuario.type(screen.getByLabelText("CNPJ"), CNPJ_VALIDO);

    await waitFor(() =>
      expect(screen.getByLabelText("Razão social")).toHaveValue("Distribuidora Ponte Alta Ltda"),
    );
    expect(screen.getByLabelText("Nome fantasia")).toHaveValue("Ponte Alta");
    expect(screen.getByLabelText("UF")).toHaveValue("MG");
    expect(screen.getByLabelText("Código do município (IBGE)")).toHaveValue("3127107");
    expect(screen.getByLabelText("Situação cadastral")).toHaveValue("Ativa");
    expect(screen.getByLabelText("Enquadramento")).toHaveValue("simples");
    expect(screen.getByLabelText("CNPJ")).toHaveValue("11.222.333/0001-81");
    expect(pedidos.filter((p) => p.caminho.startsWith("/api/v1/cnpj/"))).toHaveLength(1);
  });

  it("consulta o CNPJ alfanumérico sem máscara", async () => {
    const { pedidos } = simularApi({
      ...equipe,
      [`GET /api/v1/cnpj/${CNPJ_ALFANUMERICO}`]: {
        corpo: { dados: { disponivel: true, empresa: null } },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCliente aoSalvar={vi.fn()} />);

    await usuario.type(screen.getByLabelText("CNPJ"), "12.ABC.345/01DE-35");

    await waitFor(() =>
      expect(pedidos.some((p) => p.caminho === `/api/v1/cnpj/${CNPJ_ALFANUMERICO}`)).toBe(true),
    );
    expect(await screen.findByText(/Não encontramos esse CNPJ/)).toBeInTheDocument();
  });

  it("recusa dígito errado antes de consultar", async () => {
    const { pedidos } = simularApi(equipe);
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCliente aoSalvar={vi.fn()} />);

    await usuario.type(screen.getByLabelText("CNPJ"), "11222333000182");

    expect(
      await screen.findByText("Confira o CNPJ: o dígito verificador não bate."),
    ).toBeInTheDocument();
    expect(pedidos.some((p) => p.caminho.startsWith("/api/v1/cnpj/"))).toBe(false);
  });

  it("segue no cadastro manual com aviso quando a consulta não está disponível", async () => {
    const { pedidos } = simularApi({
      ...equipe,
      [`GET /api/v1/cnpj/${CNPJ_VALIDO}`]: {
        corpo: { dados: { disponivel: false, empresa: null } },
      },
      "POST /api/v1/clientes": { status: 201, corpo: { dados: clienteExemplo } },
    });
    const usuario = userEvent.setup();
    const aoSalvar = vi.fn();
    renderizarComConsultas(<FormularioCliente aoSalvar={aoSalvar} />);

    await usuario.type(screen.getByLabelText("CNPJ"), CNPJ_VALIDO);
    expect(await screen.findByText(/Não conseguimos consultar agora/)).toBeInTheDocument();

    await usuario.type(screen.getByLabelText("Razão social"), "Mercado Boa Compra Ltda");
    await usuario.click(screen.getByRole("button", { name: "Cadastrar cliente" }));

    await waitFor(() => expect(aoSalvar).toHaveBeenCalledWith(clienteExemplo));
    const envio = pedidos.find((p) => p.metodo === "POST");
    expect(envio?.corpo).toMatchObject({
      cnpj: CNPJ_VALIDO,
      razaoSocial: "Mercado Boa Compra Ltda",
      origem: "manual",
    });
  });

  it("marca a origem como cnpj quando a consulta preencheu", async () => {
    const { pedidos } = simularApi({
      ...equipe,
      [`GET /api/v1/cnpj/${CNPJ_VALIDO}`]: { corpo: { dados: encontrada } },
      "POST /api/v1/clientes": { status: 201, corpo: { dados: clienteExemplo } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCliente aoSalvar={vi.fn()} />);

    await usuario.type(screen.getByLabelText("CNPJ"), CNPJ_VALIDO);
    await waitFor(() =>
      expect(screen.getByLabelText("Razão social")).toHaveValue("Distribuidora Ponte Alta Ltda"),
    );
    await usuario.click(screen.getByRole("button", { name: "Cadastrar cliente" }));

    await waitFor(() => expect(pedidos.some((p) => p.metodo === "POST")).toBe(true));
    const corpo = pedidos.find((p) => p.metodo === "POST")?.corpo;
    expect(corpo).toMatchObject({
      origem: "cnpj",
      enquadramento: "simples",
      uf: "MG",
      municipioIbge: "3127107",
    });
    expect(corpo).not.toHaveProperty("regime");
  });

  it("CNPJ de Lucro Real ou Presumido chega como a definir e o analista escolhe o Presumido", async () => {
    const regular: ConsultaCnpj = {
      disponivel: true,
      empresa: { ...encontrada.empresa!, regime: "regular" },
    };
    const { pedidos } = simularApi({
      ...equipe,
      [`GET /api/v1/cnpj/${CNPJ_VALIDO}`]: { corpo: { dados: regular } },
      "POST /api/v1/clientes": { status: 201, corpo: { dados: clienteExemplo } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCliente aoSalvar={vi.fn()} />);

    await usuario.type(screen.getByLabelText("CNPJ"), CNPJ_VALIDO);
    const campo = screen.getByLabelText("Enquadramento");
    await waitFor(() => expect(campo).toHaveValue("real_ou_presumido"));
    await usuario.selectOptions(campo, "Lucro Presumido");
    await usuario.click(screen.getByRole("button", { name: "Cadastrar cliente" }));

    await waitFor(() => expect(pedidos.some((p) => p.metodo === "POST")).toBe(true));
    expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toMatchObject({
      enquadramento: "lucro_presumido",
    });
  });
});

describe("FormularioCliente: edição do enquadramento", () => {
  it("mostra as seis opções, explica o híbrido e envia só o enquadramento", async () => {
    const { pedidos } = simularApi({
      "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } },
      [`PATCH /api/v1/clientes/${clienteExemplo.id}`]: {
        corpo: {
          dados: { ...clienteExemplo, regime: "simples", enquadramento: "simples_hibrido" },
        },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCliente cliente={clienteExemplo} aoSalvar={vi.fn()} />);

    const campo = screen.getByLabelText("Enquadramento");
    expect(campo).toHaveValue("lucro_presumido");
    expect(Array.from(campo.querySelectorAll("option")).map((o) => o.textContent)).toEqual([
      "Não informado",
      "Lucro Real",
      "Lucro Presumido",
      "Lucro Real ou Presumido (a definir)",
      "Simples Nacional",
      "Simples Nacional híbrido (IBS e CBS fora do DAS)",
      "MEI",
    ]);
    expect(screen.getByText(/recolhe o IBS e a CBS por fora do DAS/)).toBeInTheDocument();

    await usuario.selectOptions(campo, "simples_hibrido");
    await usuario.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(pedidos.some((p) => p.metodo === "PATCH")).toBe(true));
    const corpo = pedidos.find((p) => p.metodo === "PATCH")?.corpo;
    expect(corpo).toMatchObject({ enquadramento: "simples_hibrido" });
    expect(corpo).not.toHaveProperty("regime");
  });
});

describe("FormularioCliente: erros do envelope", () => {
  const equipe = { "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } } };

  async function preencherEEnviar(rotaDoPost: ReturnType<typeof erroDaApi>) {
    simularApi({
      ...equipe,
      [`GET /api/v1/cnpj/${CNPJ_VALIDO}`]: {
        corpo: { dados: { disponivel: false, empresa: null } },
      },
      "POST /api/v1/clientes": rotaDoPost,
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCliente aoSalvar={vi.fn()} />);
    await usuario.type(screen.getByLabelText("CNPJ"), CNPJ_VALIDO);
    await usuario.type(screen.getByLabelText("Razão social"), "Mercado Boa Compra Ltda");
    await usuario.click(screen.getByRole("button", { name: "Cadastrar cliente" }));
  }

  it("CNPJ repetido (DUPLICADO) aparece no campo do CNPJ", async () => {
    await preencherEEnviar(erroDaApi(409, "DUPLICADO", "Esse CNPJ já existe."));
    const mensagem = await screen.findByText("Este CNPJ já está na carteira.");
    const campo = screen.getByLabelText("CNPJ");
    expect(campo).toHaveAttribute("aria-invalid", "true");
    expect(campo.getAttribute("aria-describedby")).toContain(mensagem.id);
  });

  it("detalhe de VALIDACAO aparece no campo certo", async () => {
    await preencherEEnviar(
      erroDaApi(400, "VALIDACAO", "Confira os campos.", [
        { campo: "razaoSocial", codigo: "too_big" },
      ]),
    );
    const mensagem = await screen.findByText("Esse valor é longo demais.");
    expect(screen.getByLabelText("Razão social").getAttribute("aria-describedby")).toContain(
      mensagem.id,
    );
  });

  it("LIMITE mostra a mensagem de tentativas", async () => {
    await preencherEEnviar(erroDaApi(429, "LIMITE", "x"));
    expect(
      await screen.findByText("Muitas tentativas, tente de novo em instantes."),
    ).toBeInTheDocument();
  });

  it("não envia sem razão social", async () => {
    const { pedidos } = simularApi(equipe);
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCliente aoSalvar={vi.fn()} />);
    await usuario.click(screen.getByRole("button", { name: "Cadastrar cliente" }));
    expect(await screen.findAllByText("Preencha este campo.")).not.toHaveLength(0);
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
  });
});
