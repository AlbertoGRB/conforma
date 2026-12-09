import { describe, expect, it } from "vitest";
import { CATALOGO, CATALOGO_DE_MOTIVOS } from "@conforma/dominio/analise";
import {
  buscarNotaEntrada,
  clientesDoResumoConsulta,
  CODIGOS_DE_PENDENCIA,
  ignorarEntrada,
  ignorarFaltandoEntrada,
  listarCausasConsulta,
  listarFaltandoConsulta,
  listarNotasConsulta,
  listarPendenciasDaCausaConsulta,
  MOTIVOS_NAO_APURADO,
  placarDoClienteConsulta,
  reanalisarEntrada,
  resumoConsulta,
  ROTAS_V1_ANALISE,
  salvarSimplesEntrada,
  semCorpo,
  TETO_DA_REANALISE,
} from "./v1-analise";

const UUID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const CHAVE_44 = "3".repeat(44);

describe("contrato da análise (004): Zod estrito", () => {
  it("toda entrada recusa campo a mais", () => {
    expect(semCorpo.safeParse({ x: 1 }).success).toBe(false);
    expect(semCorpo.safeParse({}).success).toBe(true);
    expect(ignorarEntrada.safeParse({ motivo: "risco_aceito", extra: true }).success).toBe(false);
    expect(buscarNotaEntrada.safeParse({ chave: CHAVE_44, extra: 1 }).success).toBe(false);
    expect(ignorarFaltandoEntrada.safeParse({ motivo: "outro", extra: 1 }).success).toBe(false);
    expect(listarCausasConsulta.safeParse({ extra: "x" }).success).toBe(false);
    expect(listarPendenciasDaCausaConsulta.safeParse({ extra: "x" }).success).toBe(false);
    expect(resumoConsulta.safeParse({ extra: "x" }).success).toBe(false);
    expect(clientesDoResumoConsulta.safeParse({ extra: "x" }).success).toBe(false);
    expect(placarDoClienteConsulta.safeParse({ extra: "x" }).success).toBe(false);
    expect(listarNotasConsulta.safeParse({ extra: "x" }).success).toBe(false);
    expect(listarFaltandoConsulta.safeParse({ extra: "x" }).success).toBe(false);
    expect(salvarSimplesEntrada.safeParse({ cAtivSN: null, aliquotas: [], extra: 1 }).success).toBe(
      false,
    );
    expect(reanalisarEntrada.safeParse({ tipo: "nota", notaId: UUID, extra: 1 }).success).toBe(
      false,
    );
  });

  it("listas têm página 1 e 20 por página de padrão, e teto de 100", () => {
    const consulta = listarCausasConsulta.parse({});
    expect(consulta).toMatchObject({
      situacao: "aberta",
      ordem: "severidade",
      pagina: 1,
      porPagina: 20,
    });
    expect(listarCausasConsulta.safeParse({ porPagina: "101" }).success).toBe(false);
    expect(listarCausasConsulta.safeParse({ pagina: "0" }).success).toBe(false);
  });

  it("causas: filtro por código do catálogo, severidade, competência e responsável", () => {
    expect(listarCausasConsulta.safeParse({ codigo: "base_diferente" }).success).toBe(true);
    expect(listarCausasConsulta.safeParse({ codigo: "inexistente" }).success).toBe(false);
    expect(listarCausasConsulta.safeParse({ severidade: "grave" }).success).toBe(false);
    expect(listarCausasConsulta.safeParse({ competencia: "2026-11" }).success).toBe(true);
    expect(listarCausasConsulta.safeParse({ competencia: "2026-13" }).success).toBe(false);
    expect(listarCausasConsulta.safeParse({ responsavelId: "eu" }).success).toBe(true);
    expect(listarCausasConsulta.safeParse({ responsavelId: UUID }).success).toBe(true);
    expect(listarCausasConsulta.safeParse({ responsavelId: "outro" }).success).toBe(false);
    expect(listarCausasConsulta.safeParse({ simulado: "sim" }).success).toBe(true);
    expect(listarCausasConsulta.safeParse({ simulado: "talvez" }).success).toBe(false);
  });

  it("notas: filtra por motivo de não apurado (acréscimo da 005) e número", () => {
    expect(listarNotasConsulta.safeParse({ motivo: "simples_nao_calculado" }).success).toBe(true);
    expect(listarNotasConsulta.safeParse({ motivo: "qualquer" }).success).toBe(false);
    expect(listarNotasConsulta.safeParse({ resultado: "sem_analise" }).success).toBe(true);
    expect(listarNotasConsulta.safeParse({ numero: "1234567890" }).success).toBe(false);
    expect(listarNotasConsulta.safeParse({ modelo: "nfse" }).success).toBe(true);
  });

  it("busca por chave: só no corpo, com 44 dígitos (ou 50 da NFS-e) e nada de letras", () => {
    expect(buscarNotaEntrada.safeParse({ chave: CHAVE_44 }).success).toBe(true);
    expect(buscarNotaEntrada.safeParse({ chave: "3".repeat(50) }).success).toBe(true);
    expect(buscarNotaEntrada.safeParse({ chave: "3".repeat(43) }).success).toBe(false);
    expect(buscarNotaEntrada.safeParse({ chave: `${"3".repeat(43)}a` }).success).toBe(false);
  });

  it("ignorar: só os quatro motivos da 004 e os três da nota faltando", () => {
    for (const motivo of ["nao_se_aplica", "risco_aceito", "erro_do_conforma", "outro"]) {
      expect(ignorarEntrada.safeParse({ motivo }).success).toBe(true);
    }
    expect(ignorarEntrada.safeParse({ motivo: "preguica" }).success).toBe(false);
    expect(ignorarEntrada.safeParse({}).success).toBe(false);
    for (const motivo of ["inutilizada", "nao_emitida", "outro"]) {
      expect(ignorarFaltandoEntrada.safeParse({ motivo }).success).toBe(true);
    }
    expect(ignorarFaltandoEntrada.safeParse({ motivo: "risco_aceito" }).success).toBe(false);
  });

  it("Simples: atividade de dois dígitos ou nula, alíquota em texto com ponto, até 36 competências", () => {
    const aliquota = { competencia: "2026-11", pIBS: "0.1000", pCBS: "0.9000" };
    expect(salvarSimplesEntrada.safeParse({ cAtivSN: "01", aliquotas: [aliquota] }).success).toBe(
      true,
    );
    expect(salvarSimplesEntrada.safeParse({ cAtivSN: null }).success).toBe(true);
    expect(salvarSimplesEntrada.parse({ cAtivSN: null }).aliquotas).toEqual([]);
    expect(salvarSimplesEntrada.safeParse({ cAtivSN: "1" }).success).toBe(false);
    expect(salvarSimplesEntrada.safeParse({ cAtivSN: "001" }).success).toBe(false);
    expect(
      salvarSimplesEntrada.safeParse({ cAtivSN: "01", aliquotas: [{ ...aliquota, pIBS: "0,10" }] })
        .success,
    ).toBe(false);
    expect(
      salvarSimplesEntrada.safeParse({ cAtivSN: "01", aliquotas: [{ ...aliquota, pCBS: 0.9 }] })
        .success,
    ).toBe(false);
    expect(
      salvarSimplesEntrada.safeParse({
        cAtivSN: "01",
        aliquotas: Array.from({ length: 37 }, () => aliquota),
      }).success,
    ).toBe(false);
  });

  it("reanálise: por nota ou por cliente, e o teto é de 5.000", () => {
    expect(reanalisarEntrada.safeParse({ tipo: "nota", notaId: UUID }).success).toBe(true);
    expect(
      reanalisarEntrada.safeParse({ tipo: "cliente", clienteId: UUID, competencia: "2026-11" })
        .success,
    ).toBe(true);
    expect(reanalisarEntrada.safeParse({ tipo: "cliente", clienteId: UUID }).success).toBe(true);
    expect(reanalisarEntrada.safeParse({ tipo: "cliente", notaId: UUID }).success).toBe(false);
    expect(reanalisarEntrada.safeParse({ tipo: "tudo" }).success).toBe(false);
    expect(TETO_DA_REANALISE).toBe(5000);
  });
});

describe("contrato da análise (004): listas e rotas", () => {
  it("as listas fechadas são as do domínio", () => {
    expect([...CODIGOS_DE_PENDENCIA].sort()).toEqual(Object.keys(CATALOGO).sort());
    expect([...MOTIVOS_NAO_APURADO].sort()).toEqual(Object.keys(CATALOGO_DE_MOTIVOS).sort());
  });

  it("as rotas ficam em /api/v1 e levam o id no caminho", () => {
    expect(ROTAS_V1_ANALISE.catalogo).toBe("/api/v1/analise/catalogo");
    expect(ROTAS_V1_ANALISE.buscarNota).toBe("/api/v1/notas/buscar");
    expect(ROTAS_V1_ANALISE.reanalisar).toBe("/api/v1/analise/reanalisar");
    expect(ROTAS_V1_ANALISE.placarDoCliente(UUID)).toBe(`/api/v1/clientes/${UUID}/placar`);
    expect(ROTAS_V1_ANALISE.simplesDoCliente(UUID)).toBe(`/api/v1/clientes/${UUID}/simples`);
    expect(ROTAS_V1_ANALISE.analiseDaNota(UUID)).toBe(`/api/v1/notas/${UUID}/analise`);
    expect(ROTAS_V1_ANALISE.ignorarCausa(UUID)).toBe(`/api/v1/causas/${UUID}/ignorar`);
    expect(ROTAS_V1_ANALISE.reabrirPendencia(UUID)).toBe(`/api/v1/pendencias/${UUID}/reabrir`);
    expect(ROTAS_V1_ANALISE.ignorarFaltando(UUID)).toBe(`/api/v1/analise/faltando/${UUID}/ignorar`);
  });

  it("a chave de acesso nunca vai na URL: nenhuma rota de busca recebe a chave no caminho", () => {
    expect(ROTAS_V1_ANALISE.buscarNota).not.toMatch(/\{|:|\[/);
  });
});
