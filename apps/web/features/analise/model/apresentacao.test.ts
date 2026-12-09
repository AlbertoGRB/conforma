import { describe, expect, it } from "vitest";
import { RESULTADOS_DA_ANALISE, MOTIVOS_DE_REGRA_DA_ANALISE } from "@/shared/contratos/v1-analise";
import { faltandoExemplo, placarExemplo, placarVazio } from "@/shared/testes/exemplos-analise";
import {
  competenciaAtual,
  competenciaPadrao,
  detectarChaveDeAcesso,
  faltamParaChave,
  formatarConformidade,
  formatarDecimalDeAliquota,
  formatarReais,
  grupoDoCliente,
  mesEmFechamento,
  mensagemDaRegraDaAnalise,
  numeroDeNotaDigitado,
  quantasNotas,
  rotuloDaCompetencia,
  rotuloDaSeveridade,
  rotuloDoResultado,
  textoDaCausa,
  textoDoFaltando,
  ultimasCompetencias,
} from "./apresentacao";

describe("formatarConformidade", () => {
  it("nulo vira traço, nunca 0%", () => expect(formatarConformidade(null)).toBe("—"));
  it("trunca para uma casa", () => {
    expect(formatarConformidade(0)).toBe("0,0%");
    expect(formatarConformidade(9730)).toBe("97,3%");
    expect(formatarConformidade(9140)).toBe("91,4%");
    expect(formatarConformidade(9999)).toBe("99,9%");
  });
  it("só 10.000 é 100%", () => expect(formatarConformidade(10000)).toBe("100%"));
});

describe("formatarReais", () => {
  it("formata sem passar por number", () => {
    expect(formatarReais("0.00")).toBe("R$ 0,00");
    expect(formatarReais("1234.56")).toBe("R$ 1.234,56");
    expect(formatarReais("9007199254740993.00")).toBe("R$ 9.007.199.254.740.993,00");
    expect(formatarReais("-12.5")).toBe("-R$ 12,50");
    expect(formatarReais("0.015")).toBe("R$ 0,02");
  });
  it("nulo usa o texto pedido e nunca vira R$ 0,00", () => {
    expect(formatarReais(null)).toBe("Sem valor calculado");
    expect(formatarReais(null, "Ainda não calculado")).toBe("Ainda não calculado");
  });
  it("alíquota", () => expect(formatarDecimalDeAliquota("0.9")).toBe("0,9%"));
});

const semBloqueio = {
  porSeveridade: {
    bloqueia: { apontadas: 0, abertas: 0 },
    corrigir: { apontadas: 0, abertas: 0 },
    revisar: { apontadas: 0, abertas: 0 },
  },
};

describe("grupoDoCliente", () => {
  it("cobre os seis grupos", () => {
    expect(grupoDoCliente(null)).toBe("sem_dados");
    expect(grupoDoCliente(placarVazio())).toBe("sem_notas");
    expect(grupoDoCliente(placarExemplo())).toBe("bloqueio");
    expect(
      grupoDoCliente(
        placarExemplo({
          porSeveridade: {
            bloqueia: { apontadas: 0, abertas: 0 },
            corrigir: { apontadas: 1, abertas: 1 },
            revisar: { apontadas: 0, abertas: 0 },
          },
        }),
      ),
    ).toBe("pendencia");
    expect(
      grupoDoCliente(placarExemplo({ ...semBloqueio, abertas: 0, naoApuradas: 2, semAnalise: 0 })),
    ).toBe("para_conferir");
    expect(
      grupoDoCliente(placarExemplo({ ...semBloqueio, abertas: 0, naoApuradas: 0, semAnalise: 0 })),
    ).toBe("conforme");
  });
  it("não apurado com pendência aberta zero não é conforme", () => {
    expect(grupoDoCliente(placarExemplo({ ...semBloqueio, abertas: 0, naoApuradas: 1 }))).not.toBe(
      "conforme",
    );
    expect(grupoDoCliente(placarVazio({ semAnalise: 3 }))).toBe("para_conferir");
  });
  it("com bloqueio vale mesmo sem pendência total", () => {
    expect(
      grupoDoCliente(
        placarExemplo({
          abertas: 0,
          porSeveridade: {
            bloqueia: { apontadas: 1, abertas: 1 },
            corrigir: { apontadas: 0, abertas: 0 },
            revisar: { apontadas: 0, abertas: 0 },
          },
        }),
      ),
    ).toBe("bloqueio");
  });
});

describe("rótulos", () => {
  it("nada além de conforme usa o tom de sucesso", () => {
    for (const r of [...RESULTADOS_DA_ANALISE, "sem_analise"] as const) {
      const rotulo = rotuloDoResultado(r, false);
      if (r !== "conforme") expect(rotulo.tom).not.toBe("sucesso");
      expect(rotulo.texto.length).toBeGreaterThan(0);
    }
    expect(rotuloDoResultado("nao_apurado", false).texto).toBe("Para conferir à mão");
    expect(rotuloDoResultado("conforme", true).simulado).toBe(true);
  });
  it("severidade tem texto e ícone", () => {
    expect(rotuloDaSeveridade("bloqueia")).toMatchObject({ texto: "Bloqueia", tom: "erro" });
    expect(rotuloDaSeveridade("revisar").icone).toBe("olho");
  });
});

describe("competências", () => {
  it("23h de 30/11 em São Paulo ainda é novembro", () => {
    expect(competenciaAtual(new Date("2026-12-01T02:00:00Z"))).toBe("2026-11");
    expect(competenciaAtual(new Date("2026-12-01T03:00:00Z"))).toBe("2026-12");
  });
  it("vira o ano", () => {
    expect(ultimasCompetencias(3, new Date("2027-01-15T12:00:00Z"))).toEqual([
      "2027-01",
      "2026-12",
      "2026-11",
    ]);
    expect(ultimasCompetencias(12, new Date("2026-11-25T12:00:00Z"))).toHaveLength(12);
  });
  it("rótulo por extenso", () => expect(rotuloDaCompetencia("2026-11")).toBe("novembro de 2026"));
});

describe("mês do fechamento (spec 021)", () => {
  it("do dia 1 ao dia 20, no fuso de Brasília, as telas abrem no mês anterior", () => {
    // 01/12 à 00:00 e 20/12 às 23:59 de Brasília.
    expect(competenciaPadrao(new Date("2026-12-01T03:00:00Z"))).toBe("2026-11");
    expect(competenciaPadrao(new Date("2026-12-21T02:59:00Z"))).toBe("2026-11");
    expect(mesEmFechamento(new Date("2026-12-04T15:00:00Z"))).toBe("2026-11");
  });

  it("do dia 21 em diante, no mês corrente", () => {
    expect(competenciaPadrao(new Date("2026-12-21T03:00:00Z"))).toBe("2026-12");
    expect(mesEmFechamento(new Date("2026-12-21T03:00:00Z"))).toBeNull();
    // 31/12 às 22h de Brasília já é 01/01 em UTC: ainda é dezembro, fora do fechamento.
    expect(competenciaPadrao(new Date("2027-01-01T01:00:00Z"))).toBe("2026-12");
  });

  it("em janeiro, o fechamento é de dezembro do ano anterior", () => {
    expect(competenciaPadrao(new Date("2027-01-10T12:00:00Z"))).toBe("2026-12");
    expect(mesEmFechamento(new Date("2027-01-01T03:00:00Z"))).toBe("2026-12");
  });
});

describe("chave de acesso", () => {
  const d = (n: number) => "1".repeat(n);
  it("44 e 50 dígitos, com separadores, são chave", () => {
    expect(detectarChaveDeAcesso(d(44))).toEqual({ tipo: "chave", chave: d(44) });
    expect(detectarChaveDeAcesso(`${d(20)} ${d(12)}.${d(12)}`)).toEqual({
      tipo: "chave",
      chave: d(44),
    });
    expect(detectarChaveDeAcesso(d(50))?.tipo).toBe("chave");
  });
  it("43 dígitos faltam 1", () => {
    expect(detectarChaveDeAcesso(d(43))).toEqual({ tipo: "incompleta", digitos: 43 });
    expect(faltamParaChave(43)).toBe(1);
  });
  it("45 é incompleta; letra vira busca comum; número de nota não é chave", () => {
    expect(detectarChaveDeAcesso(d(45))?.tipo).toBe("incompleta");
    expect(detectarChaveDeAcesso(`${d(43)}a`)).toBeNull();
    expect(detectarChaveDeAcesso("18204")).toBeNull();
    expect(numeroDeNotaDigitado("18.204")).toBe("18204");
    expect(numeroDeNotaDigitado("abc")).toBeNull();
  });
});

describe("textos", () => {
  it("nota faltando", () => {
    expect(textoDoFaltando(faltandoExemplo())).toBe("Falta a NF-e número 18.201");
    expect(textoDoFaltando(faltandoExemplo({ numeroAte: "18204" }))).toBe(
      "Faltam as notas 18.201 a 18.204 (NF-e)",
    );
    expect(textoDoFaltando(faltandoExemplo({ numeroDe: null, numeroAte: null }))).toBe(
      "Muitos números sem nota; pode ser troca de série",
    );
    expect(
      textoDoFaltando(faltandoExemplo({ tipo: "cliente_sem_nota", competencia: "2026-10" })),
    ).toBe("Não chegou nenhuma nota de outubro de 2026");
  });
  it("cobre todo motivo de regra", () => {
    for (const c of MOTIVOS_DE_REGRA_DA_ANALISE)
      expect(mensagemDaRegraDaAnalise(c).length).toBeGreaterThan(5);
  });
});

describe("quantasNotas e textoDaCausa", () => {
  it("uma nota fica no singular", () => {
    expect(quantasNotas(1)).toBe("1 nota");
    expect(quantasNotas(0)).toBe("0 notas");
    expect(quantasNotas(6)).toBe("6 notas");
  });
  it("a frase da causa concorda com o número de notas", () => {
    expect(textoDaCausa("revisar", 1)).toBe("1 nota para conferir");
    expect(textoDaCausa("revisar", 4)).toBe("4 notas para conferir");
    expect(textoDaCausa("bloqueia", 1)).toBe("1 ajuste resolve 1 nota");
    expect(textoDaCausa("corrigir", 6)).toBe("1 ajuste resolve 6 notas");
  });
});
