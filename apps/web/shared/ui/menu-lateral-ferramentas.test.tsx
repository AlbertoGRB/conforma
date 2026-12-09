// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { MenuLateral } from "./menu-lateral";

const props = {
  escritorio: "Contábil Aurora",
  pessoa: { nome: "Marina Alves", detalhe: "Dono" },
  aoSair: () => undefined,
};

describe("MenuLateral: Ferramentas", () => {
  it("leva à tela de ferramentas dentro do sistema, não à página pública, para qualquer papel", async () => {
    const { container, rerender } = render(<MenuLateral {...props} ativo="painel" />);
    expect(screen.getByRole("link", { name: "Ferramentas" })).toHaveAttribute(
      "href",
      "/caixa-de-ferramentas",
    );
    rerender(<MenuLateral {...props} ativo="painel" ocultos={["relatorios"]} />);
    expect(screen.getByRole("link", { name: "Ferramentas" })).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("fica marcado na própria tela", () => {
    render(<MenuLateral {...props} ativo="ferramentas" />);
    expect(screen.getByRole("link", { name: "Ferramentas" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
