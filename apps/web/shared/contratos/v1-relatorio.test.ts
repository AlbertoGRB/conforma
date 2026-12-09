import { describe, expect, it } from "vitest";
import {
  COR_PADRAO_DA_MARCA,
  TAMANHO_MAXIMO_DO_RECADO,
  TETO_DE_CAUSAS,
  VERSAO_DO_MODELO,
} from "@conforma/dominio/relatorio";
import {
  criarRelatorioEntrada,
  editarRelatorioEntrada,
  gerarRelatorioEntrada,
  listarRelatoriosConsulta,
  ROTAS_V1_RELATORIO,
} from "./v1-relatorio";

const UUID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

describe("contrato do relatório (007)", () => {
  it("criar: padrões, resumo obrigatório, sem seção repetida e campo a mais recusado", () => {
    const base = { clienteId: UUID, competencia: "2026-11" };
    expect(criarRelatorioEntrada.parse(base)).toEqual({
      ...base,
      linguagem: "dono",
      secoes: ["resumo", "valor_em_jogo", "pendencias"],
    });
    expect(criarRelatorioEntrada.safeParse({ ...base, secoes: ["pendencias"] }).success).toBe(
      false,
    );
    expect(criarRelatorioEntrada.safeParse({ ...base, secoes: ["resumo", "resumo"] }).success).toBe(
      false,
    );
    expect(criarRelatorioEntrada.safeParse({ ...base, secoes: [] }).success).toBe(false);
    expect(criarRelatorioEntrada.safeParse({ ...base, linguagem: "tecnica" }).success).toBe(false);
    expect(criarRelatorioEntrada.safeParse({ ...base, competencia: "2026-13" }).success).toBe(
      false,
    );
    expect(criarRelatorioEntrada.safeParse({ ...base, extra: 1 }).success).toBe(false);
  });

  it("editar: recado até 1.200 e vazio remove", () => {
    expect(editarRelatorioEntrada.safeParse({ recado: "" }).success).toBe(true);
    expect(
      editarRelatorioEntrada.safeParse({ recado: "a".repeat(TAMANHO_MAXIMO_DO_RECADO) }).success,
    ).toBe(true);
    expect(editarRelatorioEntrada.safeParse({ recado: "a".repeat(1201) }).success).toBe(false);
    expect(editarRelatorioEntrada.safeParse({ recado: "x", extra: 1 }).success).toBe(false);
  });

  it("gerar: só com recadoRevisado verdadeiro", () => {
    expect(gerarRelatorioEntrada.safeParse({ recadoRevisado: true }).success).toBe(true);
    expect(gerarRelatorioEntrada.safeParse({ recadoRevisado: false }).success).toBe(false);
    expect(gerarRelatorioEntrada.safeParse({}).success).toBe(false);
  });

  it("lista: porPagina até 50", () => {
    expect(listarRelatoriosConsulta.parse({})).toEqual({ pagina: 1, porPagina: 20 });
    expect(listarRelatoriosConsulta.safeParse({ porPagina: "51" }).success).toBe(false);
    expect(listarRelatoriosConsulta.safeParse({ situacao: "pronto" }).success).toBe(true);
    expect(listarRelatoriosConsulta.safeParse({ extra: 1 }).success).toBe(false);
  });

  it("rotas e constantes do domínio", () => {
    expect(ROTAS_V1_RELATORIO.relatorios).toBe("/api/v1/relatorios");
    expect(ROTAS_V1_RELATORIO.gerar(UUID)).toBe(`/api/v1/relatorios/${UUID}/gerar`);
    expect(ROTAS_V1_RELATORIO.pdf(UUID)).toBe(`/api/v1/relatorios/${UUID}/pdf`);
    expect(VERSAO_DO_MODELO).toBe(1);
    expect(TETO_DE_CAUSAS).toBe(10);
    expect(COR_PADRAO_DA_MARCA).toBe("#1D3A6E");
  });
});
