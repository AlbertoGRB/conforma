import { describe, expect, it } from "vitest";
import { redigir, serializarLog } from "./log";

// Sondas: valores que nunca podem aparecer numa linha de log.
const EMAIL_SONDA = "sonda.pessoa@exemplo.test";
const CPF_SONDA = "123.456.789-09";
const CPF_SEM_MASCARA = "12345678909";
const TELEFONE_SONDA = "+5511987654321";

describe("redator do log", () => {
  it("apaga as chaves proibidas", () => {
    const saida = redigir({
      cpf: CPF_SONDA,
      email: EMAIL_SONDA,
      telefone: TELEFONE_SONDA,
      nome: "Fulana",
      senha: "segredo-longo",
      token: "abc",
      xml: "<nfe/>",
      cookie: "sb=1",
      authorization: "Bearer x",
      cnpj: "00000000000191",
      ok: "continua",
    });
    expect(saida).toEqual({
      cpf: "[apagado]",
      email: "[apagado]",
      telefone: "[apagado]",
      nome: "[apagado]",
      senha: "[apagado]",
      token: "[apagado]",
      xml: "[apagado]",
      cookie: "[apagado]",
      authorization: "[apagado]",
      cnpj: "[apagado]",
      ok: "continua",
    });
  });

  it("apaga variações de nome da chave, em qualquer profundidade", () => {
    const saida = redigir({
      detalhe: { emailContato: EMAIL_SONDA, lista: [{ tokenTurnstile: "t" }, { Senha: "s" }] },
    });
    expect(JSON.stringify(saida)).not.toContain(EMAIL_SONDA);
    expect(saida).toEqual({
      detalhe: {
        emailContato: "[apagado]",
        lista: [{ tokenTurnstile: "[apagado]" }, { Senha: "[apagado]" }],
      },
    });
  });

  it("apaga e-mail, CPF e telefone que aparecem dentro de um texto qualquer", () => {
    const linha = serializarLog({
      mensagem: `falhou para ${EMAIL_SONDA}, cpf ${CPF_SONDA} e ${CPF_SEM_MASCARA}, fone ${TELEFONE_SONDA}`,
    });
    expect(linha).not.toContain(EMAIL_SONDA);
    expect(linha).not.toContain(CPF_SONDA);
    expect(linha).not.toContain(CPF_SEM_MASCARA);
    expect(linha).not.toContain("987654321");
    expect(JSON.parse(linha).mensagem).toContain("[apagado]");
  });

  it("deixa passar ids e números do log", () => {
    const saida = redigir({
      idRequisicao: "00000000-0000-4000-8000-000000000001",
      status: 200,
      latenciaMs: 12,
    });
    expect(saida).toEqual({
      idRequisicao: "00000000-0000-4000-8000-000000000001",
      status: 200,
      latenciaMs: 12,
    });
  });

  it("não quebra com ciclo", () => {
    const a: Record<string, unknown> = { x: 1 };
    a.self = a;
    expect(() => serializarLog(a)).not.toThrow();
  });
});
