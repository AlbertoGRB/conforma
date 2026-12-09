// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { PaginaDeFerramentas } from "./pagina-de-ferramentas";

describe("PaginaDeFerramentas", () => {
  it("reúne as duas ferramentas e o convite para o teste grátis, sem pedir login", () => {
    renderizarComConsultas(<PaginaDeFerramentas />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Ferramentas grátis" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "DANFSe no navegador" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Consulta de classificação" })).toBeInTheDocument();
    expect(
      screen.getByText("Confira todas as notas da carteira: teste grátis"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Começar o teste grátis" })).toHaveAttribute(
      "href",
      "/criar-conta",
    );
  });

  it("tem um jeito de entrar no Conforma e a ressalva de que não é serviço do governo", () => {
    renderizarComConsultas(<PaginaDeFerramentas />);
    expect(screen.getByRole("link", { name: "Entrar no Conforma" })).toHaveAttribute(
      "href",
      "/painel",
    );
    expect(screen.getByText(/Não é um serviço do governo/)).toBeInTheDocument();
  });

  it("passa no axe, com landmark, um h1 só e link para pular ao conteúdo", async () => {
    const { container } = renderizarComConsultas(<PaginaDeFerramentas />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pular para o conteúdo" })).toHaveAttribute(
      "href",
      "#conteudo",
    );
    expect(await violacoesDeAcessibilidade(container, { paginaInteira: true })).toEqual([]);
  });
});
