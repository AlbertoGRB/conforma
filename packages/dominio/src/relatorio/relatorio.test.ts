import { describe, expect, it } from "vitest";
import { conferirEntrada, conferirSaida, preencher, textoDeReserva } from "../redacao/index.ts";
import {
  COR_PADRAO_DA_MARCA,
  compor,
  contrasteComBranco,
  corLegivel,
  dadosValidos,
  formatarCompetencia,
  formatarConformidade,
  formatarData,
  formatarDataEHora,
  formatarDinheiro,
  montarDados,
  nomeDoClienteNoRelatorio,
  pedidoDoRecado,
  recadoComDadoPessoal,
  textoDaCausa,
  valoresDoRecado,
  type DadosDoRelatorio,
  type FonteLida,
  type OpcoesDoRelatorio,
} from "./index.ts";

const AGORA = "2026-11-25T15:30:00.000Z";

function fonte(
  sobre: Partial<FonteLida> = {},
  placar: Partial<FonteLida["placar"]> = {},
): FonteLida {
  return {
    placar: {
      notasConferidas: 412,
      conformidadeBp: 8620,
      abertas: 57,
      corrigidas: 48,
      ignoradas: 2,
      porSeveridade: {
        bloqueia: { apontadas: 2 },
        corrigir: { apontadas: 5 },
        revisar: { apontadas: 1 },
      },
      naoApuradas: 3,
      simuladas: 0,
      foraDaReforma: 0,
      semAnalise: 0,
      valorEmJogo: "1234.56",
      valorEmJogo2027: null,
      valorConferido: null,
      ...placar,
    },
    anterior: { competencia: "2026-10", conformidadeBp: 8400 },
    causas: [
      {
        codigo: "base_diferente",
        severidade: "corrigir",
        simulado: false,
        notasAbertas: 12,
        valorEmJogo: "100.00",
        exemplo: { titulo: "Base de cálculo diferente", orientacao: "Ajuste a base." },
      },
      {
        codigo: "xml_fora_do_leiaute",
        severidade: "bloqueia",
        simulado: false,
        notasAbertas: 2,
        valorEmJogo: null,
        exemplo: { titulo: "XML fora do leiaute", orientacao: "Peça o arquivo." },
      },
    ],
    faltando: [
      {
        tipo: "numeracao",
        modelo: "nfe",
        serie: "1",
        numeroDe: "18201",
        numeroAte: "18201",
        competencia: null,
      },
    ],
    notas: {
      itens: [
        {
          modelo: "nfe",
          numero: "55",
          serie: "1",
          emitidaEm: "2026-11-03",
          piorSeveridade: "corrigir",
        },
      ],
      total: 1,
    },
    versaoRegras: "1.0.0",
    versaoMotor: null,
    ...sobre,
  };
}
function opcoes(sobre: Partial<OpcoesDoRelatorio> = {}): OpcoesDoRelatorio {
  return {
    agora: AGORA,
    competencia: "2026-11",
    linguagem: "dono",
    secoes: ["resumo", "valor_em_jogo", "pendencias", "anexo_de_notas"],
    escritorio: { nome: "Contábil Ação", corMarca: "#1D3A6E", logoCaminho: null },
    cliente: {
      razaoSocial: "Padaria Fictícia Ltda",
      nomeFantasia: null,
      regime: "simples",
      cnpj: "12345678000190",
    },
    recado: null,
    ...sobre,
  };
}
function dados(f = fonte(), o = opcoes()): DadosDoRelatorio {
  const r = montarDados(f, o);
  if ("recusa" in r) throw new Error(r.recusa);
  return r;
}

describe("formatadores", () => {
  it("dinheiro em BigInt, com milhar e centavos", () => {
    expect(formatarDinheiro("1234.56")).toBe("R$ 1.234,56");
    expect(formatarDinheiro("0")).toBe("R$ 0,00");
    expect(formatarDinheiro("5.5")).toBe("R$ 5,50");
    expect(formatarDinheiro("1234567890123.45")).toBe("R$ 1.234.567.890.123,45");
    expect(formatarDinheiro("0.005")).toBe("R$ 0,01");
  });
  it("data, data e hora de Brasília e competência", () => {
    expect(formatarData("2026-11-03")).toBe("03/11/2026");
    expect(formatarData("2026-11-03T02:00:00Z")).toBe("02/11/2026");
    expect(formatarDataEHora(AGORA)).toBe("25/11/2026 às 12:30");
    expect(formatarCompetencia("2026-11")).toBe("novembro de 2026");
    expect(() => formatarCompetencia("2026-13")).toThrow();
  });
  it("conformidade trunca e nunca sobe por arredondamento", () => {
    expect(formatarConformidade(8620)).toBe("86,2%");
    expect(formatarConformidade(9999)).toBe("99,9%");
    expect(formatarConformidade(10000, true)).toBe("99,9%");
    expect(formatarConformidade(10000)).toBe("100,0%");
    expect(formatarConformidade(0)).toBe("0,0%");
    expect(formatarConformidade(8629)).toBe("86,2%");
    expect(formatarConformidade(null)).toBe("não apurado");
  });
});

describe("regras pequenas", () => {
  it("nome do cliente: MEI e CPF no fim viram só o CNPJ", () => {
    const base = { nomeFantasia: null, cnpj: "12345678000190" };
    expect(
      nomeDoClienteNoRelatorio({ ...base, razaoSocial: "Fulano de Tal", regime: "mei" }),
    ).toEqual({ nome: null, ocultado: true });
    expect(
      nomeDoClienteNoRelatorio({ ...base, razaoSocial: "Fulano 12345678909", regime: "simples" }),
    ).toEqual({ nome: null, ocultado: true });
    expect(
      nomeDoClienteNoRelatorio({ ...base, razaoSocial: "Fulano 123.456.789-09", regime: "simples" })
        .ocultado,
    ).toBe(true);
    expect(
      nomeDoClienteNoRelatorio({ ...base, razaoSocial: "Fulano Individual", regime: "simples" }),
    ).toEqual({ nome: "Fulano Individual", ocultado: false });
    expect(
      nomeDoClienteNoRelatorio({
        ...base,
        razaoSocial: "Padaria Ltda",
        nomeFantasia: "Padaria",
        regime: "regular",
      }).nome,
    ).toBe("Padaria Ltda");
  });
  it("cor legível escurece até 4,5 para 1", () => {
    expect(corLegivel(null)).toBe(COR_PADRAO_DA_MARCA);
    expect(corLegivel("nada")).toBe(COR_PADRAO_DA_MARCA);
    for (const cor of ["#FFFFFF", "#FFFF00", "#000000", "#1D3A6E", "#AAAAAA"]) {
      expect(contrasteComBranco(corLegivel(cor))).toBeGreaterThanOrEqual(4.5);
    }
    expect(corLegivel("#1D3A6E")).toBe("#1D3A6E");
    expect(corLegivel("#000000")).toBe("#000000");
  });
  it("recado com dado pessoal", () => {
    for (const ruim of [
      "CPF 123.456.789-09",
      "cpf 12345678909",
      "a@b.com",
      "ligue (11) 91234-5678",
      "+55 11 91234-5678",
      "11912345678",
      "3333-4444",
    ]) {
      expect(recadoComDadoPessoal(ruim), ruim).toBe(true);
    }
    for (const bom of [
      "O CNPJ 12.345.678/0001-90 está certo",
      "cnpj 12345678000190",
      "Nenhuma pendência em novembro de 2026",
      "Foram 412 notas",
    ]) {
      expect(recadoComDadoPessoal(bom), bom).toBe(false);
    }
  });
  it("texto da causa nos dois modos e código desconhecido", () => {
    const c = {
      codigo: "base_diferente",
      titulo: "Base do catálogo",
      orientacao: "Orientação do catálogo",
    };
    expect(textoDaCausa(c, "dono").titulo).toBe(
      "Valor sobre o qual o imposto é calculado está errado",
    );
    expect(textoDaCausa(c, "fiscal")).toEqual({
      titulo: "[base_diferente] Base do catálogo",
      comoCorrigir: "Orientação do catálogo",
    });
    expect(textoDaCausa({ ...c, codigo: "novo_codigo" }, "dono")).toEqual({
      titulo: "Base do catálogo",
      comoCorrigir: "Orientação do catálogo",
    });
  });
});

describe("montarDados", () => {
  it("monta o retrato com os números da fonte e ordena as causas por severidade", () => {
    const d = dados();
    expect(d.placar.conformidadeBp).toBe(8620);
    expect(d.placar.bloqueiamApontadas).toBe(2);
    expect(d.causas.map((c) => c.codigo)).toEqual(["xml_fora_do_leiaute", "base_diferente"]);
    expect(d.anterior).toEqual({ competencia: "2026-10", conformidadeBp: 8400 });
    expect(d.avisos).toContain("competencia_em_andamento");
    expect(() => dadosValidos(JSON.parse(JSON.stringify(d)))).not.toThrow();
  });
  it("recusa sem nota conferida, com análise em andamento e competência futura", () => {
    expect(montarDados(fonte({}, { conformidadeBp: null }), opcoes())).toEqual({
      recusa: "SEM_NOTAS_CONFERIDAS",
    });
    expect(montarDados(fonte({}, { semAnalise: 7 }), opcoes())).toEqual({
      recusa: "ANALISE_EM_ANDAMENTO",
      detalhe: 7,
    });
    expect(montarDados(fonte(), opcoes({ competencia: "2026-12" }))).toEqual({
      recusa: "COMPETENCIA_FUTURA",
    });
  });
  it("aplica os tetos e conta o 'e mais N'", () => {
    const causas = Array.from({ length: 12 }, (_, i) => ({
      codigo: "base_diferente" as const,
      severidade: "corrigir" as const,
      simulado: false,
      notasAbertas: i + 1,
      valorEmJogo: String(i),
      exemplo: { titulo: "t", orientacao: "o" },
    }));
    const faltando = Array.from({ length: 30 }, (_, i) => ({
      tipo: "numeracao" as const,
      modelo: "nfe" as const,
      serie: "1",
      numeroDe: String(i + 1),
      numeroAte: String(i + 1),
      competencia: null,
    }));
    const itens = Array.from({ length: 450 }, (_, i) => ({
      modelo: "nfe" as const,
      numero: String(i + 1),
      serie: "1",
      emitidaEm: "2026-11-03",
      piorSeveridade: null,
    }));
    const d = dados(fonte({ causas, faltando, notas: { itens, total: 450 } }));
    expect(d.causas).toHaveLength(10);
    expect(d.causasRestantes).toBe(2);
    expect(d.causas[0]!.valorEmJogo).toBe("11");
    expect(d.faltando).toHaveLength(20);
    expect(d.faltandoRestantes).toBe(10);
    expect(d.notas).toHaveLength(200);
    expect(d.notasRestantes).toBe(250);
  });
  it("falha em vez de dizer 'nenhuma pendência' quando há abertas e a lista veio vazia", () => {
    expect(() => montarDados(fonte({ causas: [] }), opcoes())).toThrow("causas_inconsistentes");
  });
  it("sem comparação quando o mês anterior não tem nota conferida; simuladas e projeção avisam", () => {
    const d = dados(
      fonte(
        { anterior: { competencia: "2026-10", conformidadeBp: null } },
        { simuladas: 4, valorEmJogo2027: "50.00" },
      ),
    );
    expect(d.anterior).toBeNull();
    expect(d.avisos).toEqual(expect.arrayContaining(["projecao_2027_parcial", "tem_simuladas"]));
  });
  it("dadosValidos recusa campo fora da lista", () => {
    const d = JSON.parse(JSON.stringify(dados())) as Record<string, unknown>;
    expect(() => dadosValidos({ ...d, cpf: "123" })).toThrow();
    expect(() => dadosValidos({ ...d, cliente: { ...(d.cliente as object), cpf: "1" } })).toThrow();
    expect(() =>
      dadosValidos({
        ...d,
        notas: [
          {
            modelo: "nfe",
            numero: "1",
            serie: null,
            emitidaEm: "x",
            piorSeveridade: null,
            valor: "1",
          },
        ],
      }),
    ).toThrow();
    expect(() => dadosValidos("texto")).toThrow();
  });
});

describe("compor", () => {
  it("usa os mesmos números da fixture", () => {
    const c = compor(dados());
    expect(c.placar?.percentual).toBe("86,2%");
    expect(c.placar?.comparacao).toBe("Em outubro era 84,0%");
    expect(c.cartoes.map((x) => x.valor)).toEqual(["412", "2", "48", "57"]);
    expect(c.valorEmJogo?.principal).toContain("R$ 1.234,56");
    expect(c.faixa).toBe("Competência em andamento: números até 25/11/2026");
    expect(c.pendencias?.itens[0]!.severidade).toBe("Risco de recusa da nota");
    expect(c.faltando?.itens[0]).toBe("Falta a nota de número 18.201 (NF-e, série 1)");
    expect(c.rodape).toEqual([
      "Conferido com os motores oficiais da Receita Federal",
      "Regras Conforma versão 1.0.0",
      "Dados de 25/11/2026 às 12:30",
    ]);
  });
  it("não deixa sumir o bloco 'fora da conferência' e nunca o soma ao percentual", () => {
    const c = compor(dados(fonte({}, { naoApuradas: 3, foraDaReforma: 1, simuladas: 2 })));
    expect(c.foraDaConferencia).toHaveLength(3);
    expect(c.foraDaConferencia[0]).toContain("3 notas ainda não puderam ser conferidas");
    expect(c.valorEmJogo?.notaSimulada).not.toBeNull();
  });
  it("mostra o nome do cliente ou só o CNPJ, e 'nenhuma pendência' só com zero abertas", () => {
    expect(compor(dados()).cabecalho.cliente).toBe("Padaria Fictícia Ltda");
    const mei = compor(
      dados(
        fonte(),
        opcoes({
          cliente: {
            razaoSocial: "Pessoa Fictícia",
            nomeFantasia: null,
            regime: "mei",
            cnpj: "12345678000190",
          },
        }),
      ),
    );
    expect(mei.cabecalho.cliente).toBe("Cliente CNPJ 12.345.678/0001-90");
    expect(mei.avisos.join(" ")).toContain("ocultado");
    const limpo = compor(
      dados(fonte({ causas: [], faltando: [] }, { abertas: 0, valorEmJogo: "0" })),
    );
    expect(limpo.pendencias?.vazio).toBe("Nenhuma pendência aberta nesta competência");
    expect(limpo.valorEmJogo).toBeNull();
  });
  it("omite o recado vazio e leva a assinatura do escritório", () => {
    expect(compor(dados()).recado).toBeNull();
    expect(
      compor(dados(fonte(), opcoes({ recado: { texto: "   ", origem: "editado" } }))).recado,
    ).toBeNull();
    expect(
      compor(dados(fonte(), opcoes({ recado: { texto: "Bom mês.", origem: "ia" } }))).recado,
    ).toEqual({ texto: "Bom mês.", assinatura: "Contábil Ação" });
  });
});

describe("pedido do recado", () => {
  it("não leva dígito, nem descrição, e todo marcador tem valor", () => {
    const d = dados();
    const p = pedidoDoRecado(d);
    const corpo = JSON.stringify(p).replace(/\{[a-z_0-9]+\}/g, "");
    expect(corpo).not.toMatch(/\d/);
    expect(p.fatos.every((f) => f.descricaoProduto === null)).toBe(true);
    const valores = valoresDoRecado(d);
    for (const m of [...p.obrigatorios, ...p.fatos.flatMap((f) => f.marcadores)])
      expect(valores).toHaveProperty([m]);
    expect(conferirEntrada(p, [])).toEqual({ ok: true });
  });
  it("o texto de reserva do recado preenche e passa nas guardas de saída", () => {
    for (const linguagem of ["dono", "fiscal"] as const) {
      const d = dados(fonte(), opcoes({ linguagem }));
      const p = pedidoDoRecado(d);
      const reserva = textoDeReserva(p);
      expect(reserva).not.toContain("Referência:");
      expect(
        conferirSaida(
          reserva,
          p.fatos.flatMap((f) => f.marcadores),
          p.obrigatorios,
        ),
      ).toEqual({ ok: true });
      expect(preencher(reserva, valoresDoRecado(d))).toContain("novembro de 2026");
    }
  });
});
