import { describe, expect, it } from "vitest";
import {
  enviarAvisoEntrada,
  listarAvisosConsulta,
  rascunhoDoAvisoEntrada,
  ROTAS_V1_AVISO,
  semCorpo,
  TETO_DE_ITENS_DO_AVISO,
} from "./v1-aviso";

const U = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, "0")}`;
const rascunho = {
  clienteId: U(1),
  contatoId: U(2),
  canal: "whatsapp" as const,
  itens: [{ causaId: U(3) }],
};

describe("contrato do aviso (006)", () => {
  it("rascunho: de 1 a 5 causas, sem repetir, e campo a mais é recusado", () => {
    expect(rascunhoDoAvisoEntrada.safeParse(rascunho).success).toBe(true);
    expect(rascunhoDoAvisoEntrada.safeParse({ ...rascunho, itens: [] }).success).toBe(false);
    expect(
      rascunhoDoAvisoEntrada.safeParse({
        ...rascunho,
        itens: [{ causaId: U(3) }, { causaId: U(3) }],
      }).success,
    ).toBe(false);
    const seis = Array.from({ length: TETO_DE_ITENS_DO_AVISO + 1 }, (_, i) => ({
      causaId: U(10 + i),
    }));
    expect(rascunhoDoAvisoEntrada.safeParse({ ...rascunho, itens: seis }).success).toBe(false);
    expect(rascunhoDoAvisoEntrada.safeParse({ ...rascunho, extra: 1 }).success).toBe(false);
    expect(rascunhoDoAvisoEntrada.safeParse({ ...rascunho, canal: "sms" }).success).toBe(false);
    expect(
      rascunhoDoAvisoEntrada.safeParse({ ...rascunho, itens: [{ causaId: U(3), notaIds: [] }] })
        .success,
    ).toBe(false);
  });

  it("envio: assunto até 150, texto até 3.000 e origem só ia ou reserva", () => {
    const envio = {
      ...rascunho,
      assunto: "Conferência",
      texto: "Olá",
      origemDoTexto: "ia",
      editado: false,
    };
    expect(enviarAvisoEntrada.safeParse(envio).success).toBe(true);
    expect(enviarAvisoEntrada.safeParse({ ...envio, texto: "a".repeat(3001) }).success).toBe(false);
    expect(enviarAvisoEntrada.safeParse({ ...envio, assunto: "a".repeat(151) }).success).toBe(
      false,
    );
    expect(enviarAvisoEntrada.safeParse({ ...envio, assunto: "   " }).success).toBe(false);
    expect(enviarAvisoEntrada.safeParse({ ...envio, origemDoTexto: "humano" }).success).toBe(false);
    expect(enviarAvisoEntrada.safeParse({ ...envio, editado: undefined }).success).toBe(false);
  });

  it("lista: filtros opcionais, padrão 1 e 20, campo a mais recusado", () => {
    expect(listarAvisosConsulta.parse({})).toEqual({ pagina: 1, porPagina: 20 });
    expect(listarAvisosConsulta.safeParse({ situacao: "caiu_para_email" }).success).toBe(true);
    expect(listarAvisosConsulta.safeParse({ situacao: "outra" }).success).toBe(false);
    expect(listarAvisosConsulta.safeParse({ extra: "x" }).success).toBe(false);
    expect(semCorpo.safeParse({ a: 1 }).success).toBe(false);
  });

  it("rotas", () => {
    expect(ROTAS_V1_AVISO.dadosDaNota(U(1))).toBe(`/api/v1/notas/${U(1)}/dados`);
    expect(ROTAS_V1_AVISO.cpfExibido(U(1))).toBe(`/api/v1/notas/${U(1)}/cpf-exibido`);
    expect(ROTAS_V1_AVISO.rascunho).toBe("/api/v1/avisos/rascunho");
    expect(ROTAS_V1_AVISO.aviso(U(1))).toBe(`/api/v1/avisos/${U(1)}`);
  });
});
