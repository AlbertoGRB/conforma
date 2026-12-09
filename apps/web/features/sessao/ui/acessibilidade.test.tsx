// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { MolduraDeAcesso } from "@/shared/ui/moldura-de-acesso";
import { ConfiraSeuEmail } from "./confira-seu-email";
import { FormularioCriarConta } from "./formulario-criar-conta";
import { FormularioEntrar } from "./formulario-entrar";
import { FormularioEsqueciSenha } from "./formulario-esqueci-senha";
import { FormularioNovaSenha } from "./formulario-nova-senha";
import { GuardaDeSessao } from "./guarda-de-sessao";

const navegar = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => navegar,
  usePathname: () => "/clientes",
}));

afterEach(() => {
  vi.unstubAllGlobals();
  navegar.replace.mockReset();
});

describe("acessibilidade das telas de acesso (axe)", () => {
  it("Entrar", async () => {
    const { container } = renderizarComConsultas(
      <MolduraDeAcesso titulo="Entrar">
        <FormularioEntrar />
      </MolduraDeAcesso>,
    );
    expect(await violacoesDeAcessibilidade(container, { paginaInteira: true })).toEqual([]);
  });

  it("Criar conta", async () => {
    const { container } = renderizarComConsultas(
      <MolduraDeAcesso titulo="Criar conta">
        <FormularioCriarConta />
      </MolduraDeAcesso>,
    );
    expect(await violacoesDeAcessibilidade(container, { paginaInteira: true })).toEqual([]);
  });

  it("Esqueci a senha", async () => {
    const { container } = renderizarComConsultas(
      <MolduraDeAcesso titulo="Esqueci a senha">
        <FormularioEsqueciSenha />
      </MolduraDeAcesso>,
    );
    expect(await violacoesDeAcessibilidade(container, { paginaInteira: true })).toEqual([]);
  });

  it("Nova senha", async () => {
    const { container } = renderizarComConsultas(
      <MolduraDeAcesso titulo="Nova senha">
        <FormularioNovaSenha />
      </MolduraDeAcesso>,
    );
    expect(await violacoesDeAcessibilidade(container, { paginaInteira: true })).toEqual([]);
  });

  it("Confira seu e-mail", async () => {
    const { container } = renderizarComConsultas(
      <MolduraDeAcesso titulo="Confira seu e-mail">
        <ConfiraSeuEmail motivo="conta" />
      </MolduraDeAcesso>,
    );
    expect(await violacoesDeAcessibilidade(container, { paginaInteira: true })).toEqual([]);
  });
});

describe("GuardaDeSessao", () => {
  it("área logada: menu lateral e conteúdo sem violações", async () => {
    simularApi({ "GET /api/v1/eu": { corpo: { dados: euExemplo() } } });
    const { container } = renderizarComConsultas(
      <GuardaDeSessao modo="area">
        <h1>Clientes</h1>
      </GuardaDeSessao>,
    );
    expect(await screen.findByRole("heading", { name: "Clientes" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Clientes" })).toHaveAttribute("aria-current", "page");
    expect(await violacoesDeAcessibilidade(container, { paginaInteira: true })).toEqual([]);
  });

  it("SEM_SESSAO manda para /entrar guardando o caminho", async () => {
    simularApi({ "GET /api/v1/eu": erroDaApi(401, "SEM_SESSAO", "Entre de novo.") });
    renderizarComConsultas(
      <GuardaDeSessao modo="area">
        <h1>Segredo</h1>
      </GuardaDeSessao>,
    );
    await vi.waitFor(() =>
      expect(navegar.replace).toHaveBeenCalledWith("/entrar?proximo=%2Fclientes"),
    );
    expect(screen.queryByText("Segredo")).not.toBeInTheDocument();
  });

  it("quem ainda não tem escritório vai para as boas-vindas", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ escritorio: null, papel: null }) } },
    });
    renderizarComConsultas(
      <GuardaDeSessao modo="area">
        <h1>Segredo</h1>
      </GuardaDeSessao>,
    );
    await vi.waitFor(() => expect(navegar.replace).toHaveBeenCalledWith("/boas-vindas"));
  });

  it("com aceite pendente vai para o novo aceite guardando o caminho", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ aceitesPendentes: ["dpa"] }) } },
    });
    renderizarComConsultas(
      <GuardaDeSessao modo="area">
        <h1>Segredo</h1>
      </GuardaDeSessao>,
    );
    await vi.waitFor(() =>
      expect(navegar.replace).toHaveBeenCalledWith("/novo-aceite?proximo=%2Fclientes"),
    );
    expect(screen.queryByText("Segredo")).not.toBeInTheDocument();
  });

  it("a tela do novo aceite abre mesmo com aceite pendente", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ aceitesPendentes: ["dpa"] }) } },
    });
    renderizarComConsultas(
      <GuardaDeSessao modo="aceite">
        <h1>Aceite</h1>
      </GuardaDeSessao>,
    );
    expect(await screen.findByRole("heading", { name: "Aceite" })).toBeInTheDocument();
    expect(navegar.replace).not.toHaveBeenCalled();
  });

  it("erro que não é de sessão mostra o erro com nova tentativa", async () => {
    simularApi({ "GET /api/v1/eu": erroDaApi(500, "ERRO_INTERNO", "Algo deu errado.") });
    renderizarComConsultas(
      <GuardaDeSessao modo="area">
        <h1>Segredo</h1>
      </GuardaDeSessao>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Algo deu errado.");
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });
});
