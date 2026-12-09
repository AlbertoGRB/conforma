// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConsultaCnpj } from "@/shared/contratos/v1";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { CNPJ_VALIDO, escritorioExemplo, euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { FormularioBoasVindas } from "./formulario-boas-vindas";

const navegar = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navegar }));

const consulta: ConsultaCnpj = {
  disponivel: true,
  empresa: {
    cnpj: CNPJ_VALIDO,
    razaoSocial: "Contábil Aurora Ltda",
    nomeFantasia: "Contábil Aurora",
    uf: "SP",
    municipioIbge: "3550308",
    situacaoCadastral: "Ativa",
    regime: "simples",
    fonte: "brasilapi",
    consultadoEm: "2026-11-24T12:00:00.000Z",
  },
};

beforeEach(() => navegar.replace.mockReset());
afterEach(() => vi.unstubAllGlobals());

const eu = euExemplo({ escritorio: null, papel: null });

describe("FormularioBoasVindas", () => {
  it("o CNPJ preenche o nome do escritório", async () => {
    simularApi({ [`GET /api/v1/cnpj/${CNPJ_VALIDO}`]: { corpo: { dados: consulta } } });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioBoasVindas eu={eu} />);

    await usuario.type(screen.getByLabelText("CNPJ do escritório"), CNPJ_VALIDO);

    await waitFor(() =>
      expect(screen.getByLabelText("Razão social")).toHaveValue("Contábil Aurora Ltda"),
    );
    expect(screen.getByLabelText("Nome fantasia")).toHaveValue("Contábil Aurora");
    expect(screen.getByLabelText("Seu nome na equipe")).toHaveValue("Marina Alves");
  });

  it("só cria o escritório com os três documentos aceitos", async () => {
    const { pedidos } = simularApi({
      [`GET /api/v1/cnpj/${CNPJ_VALIDO}`]: { corpo: { dados: consulta } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioBoasVindas eu={eu} />);

    await usuario.type(screen.getByLabelText("CNPJ do escritório"), CNPJ_VALIDO);
    await waitFor(() =>
      expect(screen.getByLabelText("Razão social")).toHaveValue("Contábil Aurora Ltda"),
    );
    await usuario.click(screen.getByLabelText(/Termos de uso/));
    await usuario.click(screen.getByRole("button", { name: "Criar escritório" }));

    expect(await screen.findAllByText("Aceite para continuar.")).toHaveLength(2);
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
  });

  it("envia os três aceites com a versão e segue para o painel", async () => {
    const { pedidos } = simularApi({
      [`GET /api/v1/cnpj/${CNPJ_VALIDO}`]: { corpo: { dados: consulta } },
      "POST /api/v1/escritorios": { status: 201, corpo: { dados: escritorioExemplo } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioBoasVindas eu={eu} />);

    await usuario.type(screen.getByLabelText("CNPJ do escritório"), CNPJ_VALIDO);
    await waitFor(() =>
      expect(screen.getByLabelText("Razão social")).toHaveValue("Contábil Aurora Ltda"),
    );
    await usuario.click(screen.getByLabelText(/Termos de uso/));
    await usuario.click(screen.getByLabelText(/Política de privacidade/));
    await usuario.click(screen.getByLabelText(/contrato de tratamento de dados/));
    await usuario.click(screen.getByRole("button", { name: "Criar escritório" }));

    await waitFor(() => expect(navegar.replace).toHaveBeenCalledWith("/painel"));
    const corpo = pedidos.find((p) => p.metodo === "POST")?.corpo as {
      cnpj: string;
      nome: string;
      nomeExibicao: string;
      aceites: { documento: string; versao: string }[];
    };
    expect(corpo.cnpj).toBe(CNPJ_VALIDO);
    expect(corpo.nome).toBe("Contábil Aurora Ltda");
    expect(corpo.nomeExibicao).toBe("Marina Alves");
    expect(corpo.aceites.map((a) => a.documento).sort()).toEqual(["dpa", "privacidade", "termos"]);
    expect(corpo.aceites.every((a) => a.versao.length > 0)).toBe(true);
  });

  it("CNPJ repetido no servidor aparece no campo", async () => {
    simularApi({
      [`GET /api/v1/cnpj/${CNPJ_VALIDO}`]: {
        corpo: { dados: { disponivel: false, empresa: null } },
      },
      "POST /api/v1/escritorios": erroDaApi(409, "DUPLICADO", "Já existe."),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioBoasVindas eu={eu} />);

    await usuario.type(screen.getByLabelText("CNPJ do escritório"), CNPJ_VALIDO);
    await usuario.type(screen.getByLabelText("Razão social"), "Contábil Aurora Ltda");
    await usuario.click(screen.getByLabelText(/Termos de uso/));
    await usuario.click(screen.getByLabelText(/Política de privacidade/));
    await usuario.click(screen.getByLabelText(/contrato de tratamento de dados/));
    await usuario.click(screen.getByRole("button", { name: "Criar escritório" }));

    expect(await screen.findByText("Já existe um escritório com este CNPJ.")).toBeInTheDocument();
  });

  it("logo recusado depois de criar o escritório fica no campo e deixa continuar", async () => {
    const { pedidos } = simularApi({
      [`GET /api/v1/cnpj/${CNPJ_VALIDO}`]: { corpo: { dados: consulta } },
      "POST /api/v1/escritorios": { status: 201, corpo: { dados: escritorioExemplo } },
      "PUT /api/v1/escritorio/logo": erroDaApi(400, "VALIDACAO", "Use um logo.", [
        { campo: "arquivo", codigo: "tipo_invalido" },
      ]),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioBoasVindas eu={eu} />);

    await usuario.type(screen.getByLabelText("CNPJ do escritório"), CNPJ_VALIDO);
    await waitFor(() =>
      expect(screen.getByLabelText("Razão social")).toHaveValue("Contábil Aurora Ltda"),
    );
    await usuario.upload(
      screen.getByLabelText("Logo do escritório"),
      new File(["não é imagem"], "logo.png", { type: "image/png" }),
    );
    await usuario.click(screen.getByLabelText(/Termos de uso/));
    await usuario.click(screen.getByLabelText(/Política de privacidade/));
    await usuario.click(screen.getByLabelText(/contrato de tratamento de dados/));
    await usuario.click(screen.getByRole("button", { name: "Criar escritório" }));

    expect(await screen.findByText("Use uma imagem PNG, JPG ou SVG.")).toBeInTheDocument();
    expect(navegar.replace).not.toHaveBeenCalled();

    await usuario.click(screen.getByRole("button", { name: "Continuar sem o logo" }));
    await waitFor(() => expect(navegar.replace).toHaveBeenCalledWith("/painel"));
    expect(pedidos.filter((p) => p.metodo === "POST")).toHaveLength(1);
  });
});
