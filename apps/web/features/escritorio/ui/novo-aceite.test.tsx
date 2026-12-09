// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { NovoAceite } from "./novo-aceite";

const navegar = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navegar }));

afterEach(() => {
  vi.unstubAllGlobals();
  navegar.replace.mockReset();
});

const pendentes = ["termos", "dpa"] as const;
const comPendencias = (papel: "dono" | "analista") =>
  euExemplo({ papel, aceitesPendentes: [...pendentes] });

describe("NovoAceite", () => {
  it("lista só os documentos pendentes, com link para cada um, e passa no axe", async () => {
    simularApi({ "GET /api/v1/eu": { corpo: { dados: comPendencias("dono") } } });
    const { container } = renderizarComConsultas(<NovoAceite proximo="/clientes" />);

    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Termos de uso" })).toHaveAttribute("href", "/termos");
    expect(screen.getByRole("link", { name: /DPA/ })).toHaveAttribute("href", "/dpa");
    expect(screen.queryByRole("link", { name: "Política de privacidade" })).toBeNull();
    expect(await violacoesDeAcessibilidade(container, { paginaInteira: true })).toEqual([]);
  });

  it("exige marcar tudo e envia para /api/v1/termos/aceites com a versão vigente", async () => {
    const { pedidos } = simularApi({
      "GET /api/v1/eu": { corpo: { dados: comPendencias("dono") } },
      "POST /api/v1/termos/aceites": { status: 201, corpo: { dados: { aceitos: [...pendentes] } } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<NovoAceite proximo="/configuracoes/equipe" />);

    await screen.findByRole("button", { name: "Aceitar e continuar" });
    await usuario.click(screen.getByRole("button", { name: "Aceitar e continuar" }));
    expect(await screen.findAllByText("Aceite para continuar.")).toHaveLength(2);
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);

    for (const caixa of screen.getAllByRole("checkbox")) await usuario.click(caixa);
    await usuario.click(screen.getByRole("button", { name: "Aceitar e continuar" }));

    await vi.waitFor(() => expect(navegar.replace).toHaveBeenCalledWith("/configuracoes/equipe"));
    expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({
      documentos: [
        { documento: "termos", versao: "2026-11-24" },
        { documento: "dpa", versao: "2026-11-24" },
      ],
    });
  });

  it("destino fora do site volta para /painel", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: comPendencias("dono") } },
      "POST /api/v1/termos/aceites": { status: 201, corpo: { dados: { aceitos: [] } } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<NovoAceite proximo="//outro.test" />);
    await screen.findByRole("button", { name: "Aceitar e continuar" });
    for (const caixa of screen.getAllByRole("checkbox")) await usuario.click(caixa);
    await usuario.click(screen.getByRole("button", { name: "Aceitar e continuar" }));
    await vi.waitFor(() => expect(navegar.replace).toHaveBeenCalledWith("/painel"));
  });

  it("mostra o erro do servidor sem sair da tela", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: comPendencias("dono") } },
      "POST /api/v1/termos/aceites": erroDaApi(
        422,
        "REGRA_DE_NEGOCIO",
        "A versão não é a vigente.",
      ),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<NovoAceite proximo="/clientes" />);
    await screen.findByRole("button", { name: "Aceitar e continuar" });
    for (const caixa of screen.getAllByRole("checkbox")) await usuario.click(caixa);
    await usuario.click(screen.getByRole("button", { name: "Aceitar e continuar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A versão não é a vigente.");
    expect(navegar.replace).not.toHaveBeenCalled();
  });

  it("quem não é dono vê o aviso, os links e só o botão Sair, e sair chama a sessão", async () => {
    const { pedidos } = simularApi({
      "GET /api/v1/eu": { corpo: { dados: comPendencias("analista") } },
      "DELETE /api/v1/sessao": { status: 204 },
    });
    const usuario = userEvent.setup();
    const { container } = renderizarComConsultas(<NovoAceite proximo="/clientes" />);

    expect(await screen.findByText(/o dono do escritório precisa aceitar/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Termos de uso" })).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Aceitar/ })).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(await violacoesDeAcessibilidade(container, { paginaInteira: true })).toEqual([]);

    await usuario.click(screen.getByRole("button", { name: "Sair" }));
    await vi.waitFor(() => expect(navegar.replace).toHaveBeenCalledWith("/entrar"));
    expect(pedidos.some((p) => p.metodo === "DELETE" && p.caminho === "/api/v1/sessao")).toBe(true);
  });

  it("sem pendência, segue direto para o destino", async () => {
    simularApi({ "GET /api/v1/eu": { corpo: { dados: euExemplo() } } });
    renderizarComConsultas(<NovoAceite proximo="/configuracoes/equipe" />);
    await vi.waitFor(() => expect(navegar.replace).toHaveBeenCalledWith("/configuracoes/equipe"));
  });
});
