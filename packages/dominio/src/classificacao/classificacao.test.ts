import { describe, expect, it } from "vitest";
import {
  chaveDaVersao,
  interpretarBusca,
  montarTabelas,
  normalizarTexto,
  type DadosDoMotor,
} from "./index.ts";

describe("normalizarTexto", () => {
  it("tira acento, caixa e espaço sobrando", () => {
    expect(normalizarTexto("  Serviços   de CONSTRUÇÃO ")).toBe("servicos de construcao");
  });
});

describe("interpretarBusca", () => {
  it("recusa busca com menos de 2 caracteres", () => {
    expect(interpretarBusca("")).toEqual({ ok: false, motivo: "curta" });
    expect(interpretarBusca("  a ")).toEqual({ ok: false, motivo: "curta" });
    expect(interpretarBusca("7")).toEqual({ ok: false, motivo: "curta" });
  });

  it("separa código de texto: só dígito e pontuação vira número", () => {
    expect(interpretarBusca("000001")).toEqual({
      ok: true,
      busca: { tipo: "numero", digitos: "000001" },
    });
    expect(interpretarBusca("2203.00.00")).toEqual({
      ok: true,
      busca: { tipo: "numero", digitos: "22030000" },
    });
    expect(interpretarBusca("1.0101.12.00")).toEqual({
      ok: true,
      busca: { tipo: "numero", digitos: "101011200" },
    });
  });

  it("palavra vira lista de palavras normalizadas", () => {
    expect(interpretarBusca("Transporte  Público")).toEqual({
      ok: true,
      busca: { tipo: "texto", palavras: ["transporte", "publico"] },
    });
  });

  it("texto com número no meio continua sendo texto", () => {
    expect(interpretarBusca("art 103")).toEqual({
      ok: true,
      busca: { tipo: "texto", palavras: ["art", "103"] },
    });
  });

  it("número com mais de 9 dígitos não casa com nada, mas não quebra", () => {
    expect(interpretarBusca("12345678901")).toEqual({
      ok: true,
      busca: { tipo: "numero", digitos: "12345678901" },
    });
  });

  it("um dígito depois de limpar a pontuação também é busca curta", () => {
    expect(interpretarBusca("0.")).toEqual({ ok: false, motivo: "curta" });
  });

  it("recusa número com mais de 20 dígitos, antes de chegar ao banco", () => {
    expect(interpretarBusca("1".repeat(20)).ok).toBe(true);
    expect(interpretarBusca("1".repeat(21))).toEqual({ ok: false, motivo: "longa" });
    expect(interpretarBusca("1234.5678.9012.3456.7890.1")).toEqual({ ok: false, motivo: "longa" });
  });

  it("recusa mais de 10 palavras", () => {
    expect(interpretarBusca("a1 b2 c3 d4 e5 f6 g7 h8 i9 j0").ok).toBe(true);
    expect(interpretarBusca("a1 b2 c3 d4 e5 f6 g7 h8 i9 j0 k1")).toEqual({
      ok: false,
      motivo: "palavras_demais",
    });
  });

  it("recusa palavra com mais de 40 caracteres", () => {
    expect(interpretarBusca("x".repeat(40)).ok).toBe(true);
    expect(interpretarBusca(`servico ${"x".repeat(41)}`)).toEqual({
      ok: false,
      motivo: "palavra_longa",
    });
  });
});

const versao = {
  versaoApp: "1.7.2",
  versaoDb: "V0073",
  dataVersaoDb: "2026-11-09",
  descricaoVersaoDb: "Nova tabela",
};

const base = (): DadosDoMotor => ({
  versao,
  dataReferencia: "2026-12-03",
  classificacoes: [
    {
      codigo: "000001",
      descricao: "Situações tributadas integralmente pelo IBS e CBS.",
      tipoAliquota: "Padrão",
      nomenclatura: "NBS ou NCM",
      descricaoTratamentoTributario: "Tributação integral",
      percentualReducaoCbs: 0,
      percentualReducaoIbsUf: 0,
      percentualReducaoIbsMun: 0,
      dataAtualizacao: "2026-10-01",
      tiposDfe: [
        { sigla: "NF-e", descricao: "Nota Fiscal Eletrônica" },
        { sigla: "NFS-e", descricao: "Nota Fiscal de Serviços Eletrônica" },
      ],
    },
    {
      codigo: "011001",
      descricao: "Planos de assistência funerária.",
      tipoAliquota: "Uniforme nacional (referência)",
      nomenclatura: "NBS",
      descricaoTratamentoTributario: "Tributação com alíquotas uniformes reduzidas em 60%",
      percentualReducaoCbs: 60,
      percentualReducaoIbsUf: 60,
      percentualReducaoIbsMun: 60,
      dataAtualizacao: "2026-10-01",
      tiposDfe: [{ sigla: "NFS-e", descricao: "Nota Fiscal de Serviços Eletrônica" }],
    },
    {
      codigo: "400001",
      descricao: "Isenção de exemplo",
      tipoAliquota: "Sem alíquota",
      nomenclatura: "Não possui",
      descricaoTratamentoTributario: "Isenção",
      percentualReducaoCbs: 100,
      percentualReducaoIbsUf: 100,
      percentualReducaoIbsMun: 100,
      dataAtualizacao: "2026-10-01",
      tiposDfe: [],
    },
  ],
  situacoes: [
    {
      codigo: "000",
      descricao: "Tributação integral",
      classificacoes: ["000001"],
    },
    { codigo: "011", descricao: "Alíquotas uniformes reduzidas", classificacoes: ["011001"] },
    { codigo: "400", descricao: "Isenção", classificacoes: ["400001"] },
  ],
  fundamentacoes: [
    {
      codigoClassificacaoTributaria: "000001",
      texto: "Regra Geral",
      textoCurto: "LC 214/2025",
      referenciaNormativa: "LIVRO I \\n\\nDO IBS E DA CBS \\n\\nTÍTULO I",
    },
  ],
  ncms: [{ ncm: "22030000", descricao: "Bebidas não alcoólicas" }],
  nbs: [
    { codigo: "101011100", descricao: "Construção de edificações residenciais" },
    { codigo: "101011200", descricao: "Construção de edificações maiores" },
  ],
  nbsPorClassificacao: {
    "000001": ["101011100", "101011200"],
    "011001": ["101011100"],
  },
});

describe("montarTabelas", () => {
  it("monta a linha com CST, redução, documentos, vigência e fundamentação", () => {
    const t = montarTabelas(base());
    const c = t.classificacoes.find((x) => x.codigo === "011001");
    expect(c).toEqual({
      codigo: "011001",
      cst: "011",
      cstDescricao: "Alíquotas uniformes reduzidas",
      descricao: "Planos de assistência funerária.",
      tipoAliquota: "Uniforme nacional (referência)",
      nomenclatura: "NBS",
      tratamento: "Tributação com alíquotas uniformes reduzidas em 60%",
      reducaoCbs: 60,
      reducaoIbsUf: 60,
      reducaoIbsMun: 60,
      documentos: ["NFS-e"],
      atualizadaEm: "2026-10-01",
      fundamentacao: [],
      todasNbs: false,
    });
  });

  it("limpa as quebras de linha escritas como texto na referência normativa", () => {
    const t = montarTabelas(base());
    const c = t.classificacoes.find((x) => x.codigo === "000001");
    expect(c?.fundamentacao).toEqual([
      {
        texto: "Regra Geral",
        textoCurto: "LC 214/2025",
        referencia: "LIVRO I DO IBS E DA CBS TÍTULO I",
      },
    ]);
  });

  it("classificação que vale para todas as NBS vira marca, sem uma linha por NBS", () => {
    const t = montarTabelas(base());
    expect(t.classificacoes.find((x) => x.codigo === "000001")?.todasNbs).toBe(true);
    expect(t.vinculosNbs).toEqual([{ classificacao: "011001", nbs: "101011100" }]);
  });

  it("classificação sem NBS na nomenclatura nunca tem vínculo nem marca", () => {
    const t = montarTabelas(base());
    const c = t.classificacoes.find((x) => x.codigo === "400001");
    expect(c?.todasNbs).toBe(false);
    expect(t.vinculosNbs.some((v) => v.classificacao === "400001")).toBe(false);
  });

  it("guarda a chave da versão e as tabelas de NCM e NBS", () => {
    const t = montarTabelas(base());
    expect(t.versao.chave).toBe(chaveDaVersao(versao));
    expect(t.versao.chave).toBe("1.7.2|V0073|2026-11-09");
    expect(t.versao.dataReferencia).toBe("2026-12-03");
    expect(t.ncms).toEqual([{ ncm: "22030000", descricao: "Bebidas não alcoólicas" }]);
    expect(t.nbs).toHaveLength(2);
  });

  it("recusa resposta vazia: o que está gravado nunca é trocado por nada", () => {
    expect(() => montarTabelas({ ...base(), classificacoes: [] })).toThrow(/vazia/);
    expect(() => montarTabelas({ ...base(), ncms: [] })).toThrow(/vazia/);
    expect(() => montarTabelas({ ...base(), nbs: [] })).toThrow(/vazia/);
  });

  it("classificação sem CST conhecido recusa a cópia inteira", () => {
    const dados = base();
    dados.situacoes = dados.situacoes.filter((s) => s.codigo !== "400");
    expect(() => montarTabelas(dados)).toThrow(/CST/);
  });
});
