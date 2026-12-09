// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VERSAO_DOS_DOCUMENTOS } from "@/features/escritorio/model/documentos";
import { VERSOES_VIGENTES } from "@/server/servicos/escritorio";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { AVISO_DE_RASCUNHO, DOCUMENTOS_LEGAIS, VERSAO_LEGAL, lacunasDoDocumento } from "..";
import { DocumentoLegalPagina } from "./documento-legal";

const documentos = Object.values(DOCUMENTOS_LEGAIS);

describe("versão dos documentos", () => {
  it("é a mesma que a tela grava e que o servidor confere", () => {
    expect(VERSAO_LEGAL).toBe("2026-11-24");
    expect(VERSAO_LEGAL).toBe(VERSAO_DOS_DOCUMENTOS);
    for (const slug of ["termos", "privacidade", "dpa"] as const) {
      expect(VERSOES_VIGENTES[slug]).toBe(VERSAO_LEGAL);
    }
  });
});

describe.each(documentos)("página de $titulo", (documento) => {
  it("tem aviso de rascunho, um h1, versão e índice com âncoras que existem", () => {
    const { container } = render(<DocumentoLegalPagina documento={documento} />);

    expect(screen.getByText(AVISO_DE_RASCUNHO)).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText(`Versão ${VERSAO_LEGAL}`)).toBeInTheDocument();

    const indice = screen.getByRole("navigation", { name: "Índice" });
    const links = within(indice).getAllByRole("link");
    expect(links).toHaveLength(documento.secoes.length);
    for (const link of links) {
      const id = link.getAttribute("href")!.slice(1);
      expect(container.querySelector(`[id="${id}"]`)).not.toBeNull();
    }
  });

  it("passa no axe", async () => {
    const { container } = render(<DocumentoLegalPagina documento={documento} />);
    expect(await violacoesDeAcessibilidade(container, { paginaInteira: true })).toEqual([]);
  });

  it("mostra as lacunas em destaque e não usa HTML solto", () => {
    const { container } = render(<DocumentoLegalPagina documento={documento} />);
    expect(container.querySelectorAll("mark").length).toBe(lacunasDoDocumento(documento).length);
    expect(container.querySelector("script")).toBeNull();
  });
});

describe("conteúdo", () => {
  it("não traz assinatura de coautoria nem travessão", () => {
    const texto = JSON.stringify(documentos);
    expect(texto).not.toMatch(/Co-Authored/);
    expect(texto).not.toMatch(/—/);
  });

  it("registra os fatos das specs", () => {
    const texto = JSON.stringify(documentos);
    expect(texto).toContain("30 dias depois do cancelamento");
    expect(texto).toContain("Supabase");
    expect(texto).toContain("Railway");
    expect(texto).toContain("O endereço IP não é guardado");
  });
});
