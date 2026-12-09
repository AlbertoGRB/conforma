// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { FerramentasDoEscritorio } from "./ferramentas-do-escritorio";

describe("FerramentasDoEscritorio", () => {
  it("mostra as duas ferramentas dentro do sistema", () => {
    renderizarComConsultas(<FerramentasDoEscritorio />);
    expect(screen.getByRole("heading", { level: 1, name: "Ferramentas" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "DANFSe no navegador" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Consulta de classificação" })).toBeInTheDocument();
  });

  it("não convida quem já é cliente para o teste grátis nem pede para entrar", () => {
    const { container } = renderizarComConsultas(<FerramentasDoEscritorio />);
    expect(screen.queryByText(/teste grátis/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Entrar no Conforma" })).not.toBeInTheDocument();
    expect(container.querySelector('a[href="/criar-conta"]')).toBeNull();
  });

  it("passa no axe", async () => {
    const { container } = renderizarComConsultas(<FerramentasDoEscritorio />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });
});
