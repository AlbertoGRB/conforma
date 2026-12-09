import { describe, expect, it } from "vitest";
import {
  clientesDoResumoConsulta,
  listarCausasConsulta,
  listarFaltandoConsulta,
  listarNotasConsulta,
  listarPendenciasDaCausaConsulta,
  placarDoClienteConsulta,
  resumoConsulta,
} from "@/shared/contratos/v1-analise";
import {
  consultaDeCausas,
  consultaDeClientesDoResumo,
  consultaDeFaltando,
  consultaDeNotas,
  consultaDePendenciasDaCausa,
  consultaDoPlacar,
  consultaDoResumo,
} from "./consultas";
import { podeEscrever, podeIgnorar } from "./permissoes";
import { PONTES } from "./pontes";

const objeto = (p: URLSearchParams) => Object.fromEntries(p);
const ID = "22222222-2222-4222-8222-222222222201";

describe("montadores passam pelo Zod estrito da 004", () => {
  it("causas, com todos os filtros", () => {
    const c = consultaDeCausas({
      situacao: "aberta",
      severidade: "bloqueia",
      codigo: "base_diferente",
      clienteId: ID,
      responsavelId: "eu",
      competencia: "2026-11",
      simulado: "nao",
      ordem: "notas",
      pagina: 2,
      porPagina: 5,
    });
    expect(listarCausasConsulta.parse(objeto(c))).toMatchObject({
      responsavelId: "eu",
      ordem: "notas",
      porPagina: 5,
    });
  });
  it("campo vazio não vai", () => {
    expect(consultaDeCausas({ severidade: undefined, codigo: undefined }).toString()).toBe("");
  });
  it("os demais", () => {
    expect(() =>
      resumoConsulta.parse(
        objeto(consultaDoResumo({ competencia: "2026-11", responsavelId: "eu" })),
      ),
    ).not.toThrow();
    expect(() =>
      clientesDoResumoConsulta.parse(
        objeto(
          consultaDeClientesDoResumo({
            competencia: "2026-11",
            ordem: "nome",
            pagina: 1,
            porPagina: 100,
          }),
        ),
      ),
    ).not.toThrow();
    expect(() =>
      placarDoClienteConsulta.parse(objeto(consultaDoPlacar({ competencia: "2026-11" }))),
    ).not.toThrow();
    expect(() =>
      listarNotasConsulta.parse(
        objeto(
          consultaDeNotas({
            clienteId: ID,
            resultado: "sem_analise",
            modelo: "nfe",
            numero: "18204",
            comPendenciaAberta: "sim",
            pagina: 1,
            porPagina: 20,
          }),
        ),
      ),
    ).not.toThrow();
    expect(() =>
      listarFaltandoConsulta.parse(
        objeto(consultaDeFaltando({ tipo: "numeracao", clienteId: ID, situacao: "chegou" })),
      ),
    ).not.toThrow();
    expect(() =>
      listarPendenciasDaCausaConsulta.parse(
        objeto(consultaDePendenciasDaCausa({ situacao: "aberta", pagina: 3 })),
      ),
    ).not.toThrow();
  });
});

describe("papéis e pontes", () => {
  it("leitura só lê", () => {
    expect(podeEscrever("dono")).toBe(true);
    expect(podeEscrever("analista")).toBe(true);
    expect(podeEscrever("leitura")).toBe(false);
    expect(podeEscrever(undefined)).toBe(false);
    expect(podeIgnorar("analista", "bloqueia")).toBe(true);
    expect(podeIgnorar("leitura", "revisar")).toBe(false);
  });
  it("as pontes da 006 e da 007 estão ligadas, com os caminhos combinados", () => {
    for (const ponte of [
      PONTES.nota,
      PONTES.avisarCliente,
      PONTES.relatorioDoCliente,
      PONTES.relatorios,
    ]) {
      expect(ponte.ativa).toBe(true);
    }
    expect(PONTES.nota.caminho("n1")).toBe("/notas/n1");
    expect(PONTES.avisarCliente.caminho("c1", "k1", "n1")).toBe(
      "/clientes/c1/avisar?causaId=k1&notaId=n1",
    );
    expect(PONTES.avisarCliente.caminho("c1")).toBe("/clientes/c1/avisar");
    expect(PONTES.relatorioDoCliente.caminho("c1", "2026-11")).toBe(
      "/relatorios?clienteId=c1&competencia=2026-11",
    );
    expect(PONTES.relatorios.caminho("2026-11")).toBe("/relatorios?competencia=2026-11");
    expect(PONTES.importar.caminho()).toBe("/importar");
    expect(PONTES.linkDeEnvio.caminho("c1")).toBe("/clientes/c1?aba=link-de-envio");
  });
});
