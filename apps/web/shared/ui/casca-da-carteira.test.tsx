// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { SeloDeSeveridade, SeloDoResultado } from "@/features/analise/ui/selos";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { Abas } from "./abas";
import { BarrasPorMes } from "./barras-por-mes";
import { Dialogo } from "./dialogo";
import { MenuLateral } from "./menu-lateral";
import { NavegacaoEmAbas } from "./navegacao-em-abas";

vi.mock("next/navigation", () => ({ usePathname: () => "/pendencias" }));

function Exemplo() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)}>
        Abrir
      </button>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} titulo="Por que ignorar?">
        <button type="button" onClick={() => setAberto(false)}>
          Cancelar
        </button>
      </Dialogo>
    </>
  );
}

describe("Dialogo", () => {
  it("abre com título acessível e devolve o foco a quem abriu", async () => {
    const usuario = userEvent.setup();
    const { container } = render(<Exemplo />);
    const gatilho = screen.getByRole("button", { name: "Abrir" });
    await usuario.click(gatilho);
    const dialogo = await screen.findByRole("dialog", { name: "Por que ignorar?" });
    expect(dialogo).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(gatilho).toHaveFocus();
  });

  it("Esc fecha e devolve o foco", async () => {
    const usuario = userEvent.setup();
    render(<Exemplo />);
    const gatilho = screen.getByRole("button", { name: "Abrir" });
    await usuario.click(gatilho);
    await screen.findByRole("dialog");
    await usuario.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(gatilho).toHaveFocus();
  });
});

describe("MenuLateral", () => {
  const props = {
    escritorio: "Contábil Aurora",
    pessoa: { nome: "Marina Alves", detalhe: "Dono" },
    aoSair: () => undefined,
  };

  it("Painel e Pendências navegam; a contagem entra no nome acessível", async () => {
    const { container } = render(
      <MenuLateral {...props} ativo="pendencias" pendenciasAbertas={37} />,
    );
    expect(screen.getByRole("link", { name: "Painel" })).toHaveAttribute("href", "/painel");
    const pendencias = screen.getByRole("link", { name: "Pendências, 37 abertas" });
    expect(pendencias).toHaveAttribute("href", "/pendencias");
    expect(pendencias).toHaveAttribute("aria-current", "page");
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("Resumo de hoje leva ao resumo e fica marcado na própria tela", () => {
    render(<MenuLateral {...props} ativo="resumo" />);
    const link = screen.getByRole("link", { name: "Resumo de hoje" });
    expect(link).toHaveAttribute("href", "/resumo");
    expect(link).toHaveAttribute("aria-current", "page");
  });

  it("some a contagem quando é zero ou desconhecida", () => {
    const { rerender } = render(<MenuLateral {...props} ativo="painel" pendenciasAbertas={0} />);
    expect(screen.getByRole("link", { name: "Pendências" })).toBeInTheDocument();
    rerender(<MenuLateral {...props} ativo="painel" pendenciasAbertas={null} />);
    expect(screen.getByRole("link", { name: "Pendências" })).toBeInTheDocument();
  });

  it("no computador o menu fica preso à tela e rola por dentro, sem acompanhar a página", () => {
    const { container } = render(<MenuLateral {...props} ativo="painel" />);
    const menu = container.querySelector("aside");
    expect(menu).toHaveClass("lg:sticky", "lg:top-0", "lg:h-screen", "lg:overflow-y-auto");
    expect(menu).not.toHaveClass("lg:min-h-screen");
  });

  it("Relatórios some para quem é leitura", () => {
    const { rerender } = render(<MenuLateral {...props} ativo="painel" />);
    expect(screen.getByRole("link", { name: "Relatórios" })).toHaveAttribute("href", "/relatorios");
    rerender(<MenuLateral {...props} ativo="painel" ocultos={["relatorios"]} />);
    expect(screen.queryByText("Relatórios")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Painel" })).toBeInTheDocument();
  });
});

describe("selos e barras", () => {
  it("severidade e resultado sempre têm texto; não apurado não é verde", async () => {
    const { container } = render(
      <div>
        <SeloDeSeveridade severidade="bloqueia" />
        <SeloDoResultado resultado="nao_apurado" simulado={false} />
        <SeloDoResultado resultado="conforme" simulado />
        <SeloDoResultado resultado="com_pendencia" simulado={false} piorSeveridade="corrigir" />
      </div>,
    );
    expect(screen.getByText("Bloqueia")).toBeInTheDocument();
    const naoApurado = screen.getByText("Para conferir à mão");
    expect(naoApurado.className).not.toContain("sucesso");
    expect(screen.getByText("Simulado")).toBeInTheDocument();
    expect(screen.getByText("Com pendência: corrigir")).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("barras escrevem o valor, marcam o atual e não desenham 0% para mês sem nota", async () => {
    const { container } = render(
      <BarrasPorMes
        rotulo="Conformidade mês a mês"
        barras={[
          { rotulo: "set/26", valorBp: 9100, texto: "91,0%" },
          { rotulo: "out/26", valorBp: null, texto: "—" },
          { rotulo: "nov/26", valorBp: 9730, texto: "97,3%", atual: true },
        ]}
      />,
    );
    expect(screen.getByRole("list", { name: "Conformidade mês a mês" })).toBeInTheDocument();
    expect(screen.getByText("97,3%")).toBeInTheDocument();
    expect(screen.getByText("sem notas")).toBeInTheDocument();
    expect(screen.getByText(/nov\/26 \(atual\)/)).toBeInTheDocument();
    expect(screen.queryByText("0,0%")).not.toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });
});

describe("abas", () => {
  it("abaInicial abre a aba pedida; id desconhecido cai na primeira", () => {
    const abas = [
      { id: "a", rotulo: "Visão geral", conteudo: <p>conteúdo a</p> },
      { id: "b", rotulo: "Simples", conteudo: <p>conteúdo b</p> },
    ];
    const { rerender } = render(<Abas rotulo="Seções" abas={abas} abaInicial="b" />);
    expect(screen.getByRole("tab", { name: "Simples" })).toHaveAttribute("aria-selected", "true");
    rerender(<Abas key="2" rotulo="Seções" abas={abas} abaInicial="zzz" />);
    expect(screen.getByRole("tab", { name: "Visão geral" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("NavegacaoEmAbas aceita a aba atual vinda de ?aba=", () => {
    render(
      <NavegacaoEmAbas
        rotulo="Abas"
        atual="/pendencias?aba=resolvidas"
        itens={[
          { href: "/pendencias", rotulo: "Causas abertas" },
          { href: "/pendencias?aba=resolvidas", rotulo: "Já resolvidas" },
        ]}
      />,
    );
    expect(screen.getByRole("link", { name: "Já resolvidas" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Causas abertas" })).not.toHaveAttribute(
      "aria-current",
    );
  });
});
