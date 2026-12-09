import { describe, expect, it } from "vitest";
import {
  cabeNoPlano,
  diasAte,
  podeDescer,
  podeEscrever,
  situacaoPelaData,
  type EstadoDaConta,
  type SituacaoConta,
} from "./index.ts";

// O teste vai até 24/11/2026 às 09h de Brasília.
const TESTE_ATE = new Date("2026-11-24T12:00:00.000Z");
const dia = (iso: string, hora = "15:00:00.000Z") => new Date(`${iso}T${hora}`);
const vencimento = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const conta = (extra: Partial<EstadoDaConta> = {}): EstadoDaConta => ({
  situacao: "teste",
  testeAte: TESTE_ATE,
  vencimentoAberto: null,
  canceladaEm: null,
  ...extra,
});

describe("situacaoPelaData: teste de 14 dias", () => {
  it.each([
    ["no primeiro dia", dia("2026-11-10"), "teste"],
    ["no 13º dia", dia("2026-11-23"), "teste"],
    ["no último dia, antes da hora", dia("2026-11-24", "11:59:59.000Z"), "teste"],
    ["no instante em que acaba", dia("2026-11-24", "12:00:00.000Z"), "suspensa"],
    ["no 15º dia", dia("2026-11-25"), "suspensa"],
    ["semanas depois", dia("2026-12-30"), "suspensa"],
  ] as [string, Date, SituacaoConta][])("%s", (_, hoje, esperado) => {
    expect(situacaoPelaData(conta(), hoje)).toBe(esperado);
  });

  it("conta D-3 e D-1 pelo dia de Brasília", () => {
    expect(diasAte(TESTE_ATE, dia("2026-11-21"))).toBe(3);
    expect(diasAte(TESTE_ATE, dia("2026-11-23"))).toBe(1);
    expect(diasAte(TESTE_ATE, dia("2026-11-24"))).toBe(0);
    // 00h30 de Brasília em 24/11 é o mesmo dia civil que as 09h
    expect(diasAte(TESTE_ATE, new Date("2026-11-24T03:30:00.000Z"))).toBe(0);
    // 23h30 de Brasília em 23/11 já é 24/11 em UTC, mas o dia civil continua 23
    expect(diasAte(TESTE_ATE, new Date("2026-11-24T02:30:00.000Z"))).toBe(1);
  });

  it("teste com fatura aberta continua teste até acabar o prazo", () => {
    const aberta = conta({ vencimentoAberto: vencimento("2026-11-01") });
    expect(situacaoPelaData(aberta, dia("2026-11-20"))).toBe("teste");
  });
});

describe("situacaoPelaData: atraso com 7 dias de tolerância", () => {
  it.each([
    ["sem fatura aberta", null, "2026-12-20", "ativa"],
    ["antes do vencimento", "2026-12-10", "2026-12-05", "ativa"],
    ["no dia do vencimento", "2026-12-10", "2026-12-10", "ativa"],
    ["1 dia depois", "2026-12-10", "2026-12-11", "atrasada"],
    ["7 dias depois, ainda tolerado", "2026-12-10", "2026-12-17", "atrasada"],
    ["8 dias depois", "2026-12-10", "2026-12-18", "suspensa"],
    ["um mês depois", "2026-12-10", "2027-01-10", "suspensa"],
  ] as [string, string | null, string, SituacaoConta][])("%s", (_, venc, hoje, esperado) => {
    const estado = conta({
      situacao: "ativa",
      vencimentoAberto: venc ? vencimento(venc) : null,
    });
    expect(situacaoPelaData(estado, dia(hoje))).toBe(esperado);
  });

  it("conta atrasada que pagou e não tem mais fatura aberta volta a ativa", () => {
    expect(situacaoPelaData(conta({ situacao: "atrasada" }), dia("2026-12-12"))).toBe("ativa");
  });

  it("o 8º dia só começa à meia-noite de Brasília", () => {
    const estado = conta({ situacao: "ativa", vencimentoAberto: vencimento("2026-12-10") });
    expect(situacaoPelaData(estado, new Date("2026-12-18T02:59:00.000Z"))).toBe("atrasada");
    expect(situacaoPelaData(estado, new Date("2026-12-18T03:00:00.000Z"))).toBe("suspensa");
  });
});

describe("situacaoPelaData: suspensão e cancelamento", () => {
  it("suspensa fica suspensa mesmo sem fatura aberta: só pagamento confirmado a liberta", () => {
    expect(situacaoPelaData(conta({ situacao: "suspensa" }), dia("2026-12-30"))).toBe("suspensa");
  });

  it("cancelada fica cancelada", () => {
    const cancelada = conta({ situacao: "cancelada", canceladaEm: dia("2026-12-01") });
    expect(situacaoPelaData(cancelada, dia("2027-03-01"))).toBe("cancelada");
  });

  it("cancelamento marcado para o fim do período só vale a partir da data", () => {
    const ativa = conta({ situacao: "ativa", canceladaEm: dia("2026-12-20") });
    expect(situacaoPelaData(ativa, dia("2026-12-19"))).toBe("ativa");
    expect(situacaoPelaData(ativa, dia("2026-12-20"))).toBe("cancelada");
    expect(situacaoPelaData(ativa, dia("2026-12-21"))).toBe("cancelada");
  });

  it("cancelada antes do fim do teste também é só leitura", () => {
    const antes = conta({ canceladaEm: dia("2026-11-15") });
    expect(situacaoPelaData(antes, dia("2026-11-16"))).toBe("cancelada");
  });
});

describe("podeEscrever", () => {
  it.each([
    ["teste", true],
    ["ativa", true],
    ["atrasada", true],
    ["suspensa", false],
    ["cancelada", false],
  ] as [SituacaoConta, boolean][])("%s: %s", (situacao, esperado) => {
    expect(podeEscrever(situacao)).toBe(esperado);
  });
});

describe("cabeNoPlano", () => {
  const escritorio = { limiteCnpjs: 60, limitePessoas: 6 };
  const carteira = { limiteCnpjs: 150, limitePessoas: null };

  it("cabe mais um CNPJ até o limite, não além", () => {
    expect(cabeNoPlano({ cnpjs: 0, pessoas: 1 }, escritorio, "cnpj")).toBe(true);
    expect(cabeNoPlano({ cnpjs: 59, pessoas: 1 }, escritorio, "cnpj")).toBe(true);
    expect(cabeNoPlano({ cnpjs: 60, pessoas: 1 }, escritorio, "cnpj")).toBe(false);
    expect(cabeNoPlano({ cnpjs: 75, pessoas: 1 }, escritorio, "cnpj")).toBe(false);
  });

  it("cabe mais uma pessoa até o limite, não além", () => {
    expect(cabeNoPlano({ cnpjs: 10, pessoas: 5 }, escritorio, "pessoa")).toBe(true);
    expect(cabeNoPlano({ cnpjs: 10, pessoas: 6 }, escritorio, "pessoa")).toBe(false);
  });

  it("pessoas ilimitadas nunca recusam, mas o CNPJ continua limitado", () => {
    expect(cabeNoPlano({ cnpjs: 10, pessoas: 999 }, carteira, "pessoa")).toBe(true);
    expect(cabeNoPlano({ cnpjs: 150, pessoas: 1 }, carteira, "cnpj")).toBe(false);
  });

  it("um limite não esconde o outro", () => {
    expect(cabeNoPlano({ cnpjs: 60, pessoas: 1 }, escritorio, "pessoa")).toBe(true);
    expect(cabeNoPlano({ cnpjs: 1, pessoas: 6 }, escritorio, "cnpj")).toBe(true);
  });
});

describe("podeDescer", () => {
  const essencial = { limiteCnpjs: 20, limitePessoas: 2 };

  it("pode quando o uso cabe, inclusive no limite exato", () => {
    expect(podeDescer({ cnpjs: 20, pessoas: 2 }, essencial)).toEqual({
      pode: true,
      sobram: { cnpjs: 0, pessoas: 0 },
    });
  });

  it("recusa e conta o que sobra de CNPJs", () => {
    expect(podeDescer({ cnpjs: 46, pessoas: 2 }, essencial)).toEqual({
      pode: false,
      sobram: { cnpjs: 26, pessoas: 0 },
    });
  });

  it("recusa e conta o que sobra de pessoas", () => {
    expect(podeDescer({ cnpjs: 5, pessoas: 5 }, essencial)).toEqual({
      pode: false,
      sobram: { cnpjs: 0, pessoas: 3 },
    });
  });

  it("conta os dois ao mesmo tempo", () => {
    expect(podeDescer({ cnpjs: 30, pessoas: 4 }, essencial).sobram).toEqual({
      cnpjs: 10,
      pessoas: 2,
    });
  });

  it("plano sem limite de pessoas nunca sobra pessoa", () => {
    const carteira = { limiteCnpjs: 150, limitePessoas: null };
    expect(podeDescer({ cnpjs: 100, pessoas: 50 }, carteira)).toEqual({
      pode: true,
      sobram: { cnpjs: 0, pessoas: 0 },
    });
  });
});
