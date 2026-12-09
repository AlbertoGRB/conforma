import { describe, expect, it } from "vitest";
import type { Conta, Plano } from "@/shared/contratos/v1-plano";
import {
  diasAte,
  faixaDaConta,
  linkSeguro,
  precoPorMes,
  sobraAoDescer,
  textoDaSobra,
} from "./plano";

const hoje = new Date("2026-11-24T15:00:00.000Z");
const conta = (extra: Partial<Conta> = {}): Conta => ({
  plano: "escritorio",
  situacao: "ativa",
  testeAte: "2026-12-01T15:00:00.000Z",
  proximoVencimento: null,
  planoProximo: null,
  somenteLeitura: false,
  ...extra,
});
const essencial: Plano = {
  codigo: "essencial",
  nome: "Essencial",
  limiteCnpjs: 20,
  limitePessoas: 2,
  precoCentavos: null,
  recursos: [],
  recomendado: false,
};

describe("faixa da conta", () => {
  it("conta ativa não tem faixa", () => {
    expect(faixaDaConta(conta(), hoje)).toBeNull();
  });

  it("no teste, conta os dias que faltam", () => {
    const faixa = faixaDaConta(conta({ situacao: "teste" }), hoje);
    expect(faixa?.titulo).toBe("Faltam 7 dias do teste grátis.");
    expect(faixa?.tom).toBe("info");
    expect(faixa?.acao).toBe("assinar");
  });

  it("nos últimos dias do teste o tom sobe para atenção", () => {
    const faixa = faixaDaConta(
      conta({ situacao: "teste", testeAte: "2026-11-25T10:00:00.000Z" }),
      hoje,
    );
    expect(faixa?.titulo).toBe("Falta 1 dia do teste grátis.");
    expect(faixa?.tom).toBe("atencao");
  });

  it("teste vencido fica só leitura e pede para assinar", () => {
    const faixa = faixaDaConta(conta({ situacao: "teste", somenteLeitura: true }), hoje);
    expect(faixa?.titulo).toBe("O teste grátis terminou");
    expect(faixa?.tom).toBe("erro");
  });

  it("atraso avisa da tolerância e pede o pagamento", () => {
    const faixa = faixaDaConta(conta({ situacao: "atrasada" }), hoje);
    expect(faixa?.texto).toContain("7 dias");
    expect(faixa?.acao).toBe("pagar");
  });

  it("suspensa e cancelada explicam o motivo", () => {
    expect(faixaDaConta(conta({ situacao: "suspensa", somenteLeitura: true }), hoje)?.acao).toBe(
      "pagar",
    );
    expect(faixaDaConta(conta({ situacao: "cancelada", somenteLeitura: true }), hoje)?.titulo).toBe(
      "Conta cancelada",
    );
  });
});

describe("plano", () => {
  it("diasAte nunca fica negativo", () => {
    expect(diasAte("2026-11-20T00:00:00.000Z", hoje)).toBe(0);
  });

  it("preço nulo é preço em definição", () => {
    expect(precoPorMes(null)).toBe("Preço em definição");
    expect(precoPorMes(29790).replace(/\s/g, " ")).toBe("R$ 297,90 por mês");
  });

  it("calcula e escreve o que sobra ao descer", () => {
    const sobra = sobraAoDescer({ cnpjs: 46, pessoas: 4 }, essencial);
    expect(sobra).toEqual({ cnpjs: 26, pessoas: 2 });
    expect(textoDaSobra("Essencial", sobra)).toBe(
      "Para descer para o plano Essencial, libere 26 CNPJs e 2 pessoas antes.",
    );
    expect(textoDaSobra("Essencial", { cnpjs: 1, pessoas: 0 })).toContain("1 CNPJ antes");
  });

  it("só abre link https", () => {
    expect(linkSeguro("https://sandbox.asaas.com/i/abc")).toBe("https://sandbox.asaas.com/i/abc");
    expect(linkSeguro("javascript:alert(1)")).toBeNull();
    expect(linkSeguro("http://x.test")).toBeNull();
    expect(linkSeguro(null)).toBeNull();
  });
});
