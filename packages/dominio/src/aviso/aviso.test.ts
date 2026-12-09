import { describe, expect, it } from "vitest";
import { CODIGOS_DE_PENDENCIA } from "../analise/index.ts";
import { conferirEntrada, conferirSaida, preencher, textoDeReserva } from "../redacao/index.ts";
import {
  assuntoDoAviso,
  conferirTextoDoAviso,
  formatarListaDeNotas,
  limparDescricao,
  montarPedidoDoAviso,
  rodapeDoAviso,
  TETO_DE_NOTAS_CITADAS,
  TEXTOS_AO_CLIENTE,
  type ItemParaOPedido,
} from "./index.ts";

const item = (extra: Partial<ItemParaOPedido> = {}): ItemParaOPedido => ({
  codigo: "classificacao_incompativel",
  campos: ["ncm", "cst"],
  notas: [{ rotulo: "NF-e 18.204" }, { rotulo: "NF-e 18.211" }],
  valorEmJogo: "1625.27",
  ncm: "73181500",
  nbs: null,
  descricao: "Caixa de parafusos sextavados",
  ...extra,
});
const base = (itens: ItemParaOPedido[]) => ({
  cliente: "Ponte Alta",
  contato: "Marina",
  escritorio: "Contábil Aurora",
  itens,
});

describe("TEXTOS_AO_CLIENTE", () => {
  it("tem texto para todo código da 004, sem algarismo e sem falar com o contador", () => {
    for (const codigo of CODIGOS_DE_PENDENCIA) {
      const texto = TEXTOS_AO_CLIENTE[codigo];
      expect(texto, codigo).toBeDefined();
      for (const campo of [texto.titulo, texto.orientacao]) {
        expect(campo.length, codigo).toBeGreaterThan(10);
        expect(campo, codigo).not.toMatch(/\d/);
        expect(campo.toLowerCase(), codigo).not.toMatch(
          /pe[cç]a ao cliente|o escrit[oó]rio decide/,
        );
      }
    }
    expect(Object.keys(TEXTOS_AO_CLIENTE).sort()).toEqual([...CODIGOS_DE_PENDENCIA].sort());
  });
});

describe("formatarListaDeNotas", () => {
  const notas = (n: number) => Array.from({ length: n }, (_, i) => `NF-e ${i + 1}`);
  it("uma, duas, oito e nove", () => {
    expect(formatarListaDeNotas(notas(1), TETO_DE_NOTAS_CITADAS)).toBe("NF-e 1");
    expect(formatarListaDeNotas(notas(2), TETO_DE_NOTAS_CITADAS)).toBe("NF-e 1 e NF-e 2");
    expect(formatarListaDeNotas(notas(3), TETO_DE_NOTAS_CITADAS)).toBe("NF-e 1, NF-e 2 e NF-e 3");
    const oito = formatarListaDeNotas(notas(8), TETO_DE_NOTAS_CITADAS);
    expect(oito.endsWith("NF-e 7 e NF-e 8")).toBe(true);
    expect(oito).not.toContain("mais");
    const nove = formatarListaDeNotas(notas(9), TETO_DE_NOTAS_CITADAS);
    expect(nove.endsWith("NF-e 8 e mais 1")).toBe(true);
    expect(nove).not.toContain("NF-e 9");
    expect(formatarListaDeNotas([], 8)).toBe("");
  });
});

describe("limparDescricao", () => {
  it("tira EAN, CPF, e-mail e corta em 300", () => {
    expect(limparDescricao("Caneta 7891234567895 azul")).toBe("Caneta azul");
    expect(limparDescricao("Pedido de 123.456.789-09 urgente")).toBe("Pedido de urgente");
    expect(limparDescricao("Contato ana@exemplo.test para a entrega")).toBe(
      "Contato para a entrega",
    );
    expect(limparDescricao("a".repeat(400))?.length).toBe(300);
    expect(limparDescricao("Parafuso 10 mm")).toBe("Parafuso 10 mm");
  });
  it("vazio vira nulo", () => {
    expect(limparDescricao(null)).toBeNull();
    expect(limparDescricao("   ")).toBeNull();
    expect(limparDescricao("7891234567895")).toBeNull();
  });
  it("o resultado passa na guarda de entrada da 017", () => {
    const limpa = limparDescricao(
      "Lote 12345678901234 de tinta, contato (11) 98765-4321, x@y.test",
    );
    const { pedido } = montarPedidoDoAviso(base([item({ descricao: limpa })]));
    expect(conferirEntrada(pedido, [])).toEqual({ ok: true });
  });
});

describe("conferirTextoDoAviso", () => {
  const ok = { ok: true };
  it("recusa CPF com e sem máscara", () => {
    expect(conferirTextoDoAviso("CPF 529.982.247-25 aqui")).toEqual({ ok: false, motivo: "cpf" });
    expect(conferirTextoDoAviso("CPF 52998224725 aqui")).toEqual({ ok: false, motivo: "cpf" });
  });
  it("recusa CNPJ com e sem máscara, e o alfanumérico", () => {
    expect(conferirTextoDoAviso("11.222.333/0001-81")).toEqual({ ok: false, motivo: "cnpj" });
    expect(conferirTextoDoAviso("11222333000181")).toEqual({ ok: false, motivo: "cnpj" });
    expect(conferirTextoDoAviso("12ABC34501DE35")).toEqual({ ok: false, motivo: "cnpj" });
  });
  it("recusa chave de 44 dígitos solta e em grupos", () => {
    const chave = "35270211222333000181550010000182041000182047";
    expect(conferirTextoDoAviso(`chave ${chave}`)).toEqual({
      ok: false,
      motivo: "chave_de_acesso",
    });
    const grupos = chave.match(/.{4}/g)!.join(" ");
    expect(conferirTextoDoAviso(`chave ${grupos}`)).toEqual({
      ok: false,
      motivo: "chave_de_acesso",
    });
  });
  it("recusa sequência longa que não é chave", () => {
    expect(conferirTextoDoAviso("protocolo 12345678901234567890")).toEqual({
      ok: false,
      motivo: "sequencia_longa",
    });
  });
  it("aceita número de nota, valor e telefone formatado", () => {
    expect(conferirTextoDoAviso("NF-e 18.204 e NF-e 18.211")).toEqual(ok);
    expect(conferirTextoDoAviso("Diferença de R$ 1.234,56 em 10/02/2027")).toEqual(ok);
    expect(conferirTextoDoAviso("Fale conosco: (11) 98765-4321")).toEqual(ok);
    expect(conferirTextoDoAviso("Fale conosco: +55 11 98765-4321")).toEqual(ok);
  });
  it("vazio e longo", () => {
    expect(conferirTextoDoAviso("   ")).toEqual({ ok: false, motivo: "vazio" });
    expect(conferirTextoDoAviso("a".repeat(3001))).toEqual({ ok: false, motivo: "longo" });
    expect(conferirTextoDoAviso("a".repeat(3000))).toEqual(ok);
  });
});

describe("assunto e rodapé", () => {
  it("assunto leva o escritório e cabe em 150", () => {
    expect(assuntoDoAviso("Contábil Aurora")).toBe(
      "Conferência das suas notas fiscais · Contábil Aurora",
    );
    expect(assuntoDoAviso("x".repeat(300)).length).toBe(150);
  });
  it("rodapé só existe com canal de atendimento", () => {
    expect(rodapeDoAviso(null)).toBeNull();
    expect(rodapeDoAviso("  ")).toBeNull();
    expect(rodapeDoAviso("atendimento@aurora.test")).toContain("atendimento@aurora.test");
  });
});

describe("montarPedidoDoAviso", () => {
  it("obrigatórios, um fato por causa e notas dentro do título", () => {
    const { pedido, valores } = montarPedidoDoAviso(
      base([item(), item({ codigo: "total_nao_fecha", valorEmJogo: null, ncm: null })]),
    );
    expect(pedido.tipo).toBe("aviso_cliente");
    expect(pedido.obrigatorios).toEqual(["{cliente}", "{escritorio}", "{notas_1}", "{notas_2}"]);
    expect(pedido.fatos).toHaveLength(2);
    expect(pedido.fatos[0]!.titulo).toContain("(notas {notas_1})");
    expect(pedido.fatos[1]!.titulo).toContain("(notas {notas_2})");
    expect(pedido.fatos[0]!.codigo).toBe("classificacao_incompativel");
    expect(pedido.fatos[0]!.campos).toEqual(["ncm", "cst"]);
    expect(valores["{notas_1}"]).toEqual({ tipo: "codigo", valor: "NF-e 18.204 e NF-e 18.211" });
  });

  it("valor só com valor, ncm e nbs só quando vêm, contato só no primeiro fato", () => {
    const { pedido } = montarPedidoDoAviso(
      base([
        item(),
        item({ codigo: "total_nao_fecha", valorEmJogo: null, ncm: null, nbs: "1.0101" }),
      ]),
    );
    expect(pedido.fatos[0]!.marcadores).toEqual([
      "{notas_1}",
      "{qtd_1}",
      "{valor_1}",
      "{ncm_1}",
      "{contato}",
    ]);
    expect(pedido.fatos[1]!.marcadores).toEqual(["{notas_2}", "{qtd_2}", "{nbs_2}"]);
  });

  it("valores para todo marcador, nos tipos certos", () => {
    const { pedido, valores } = montarPedidoDoAviso(base([item()]));
    const todos = new Set([...pedido.obrigatorios, ...pedido.fatos.flatMap((f) => f.marcadores)]);
    for (const m of todos) expect(valores[m], m).toBeDefined();
    expect(valores["{cliente}"]).toEqual({ tipo: "nome", valor: "Ponte Alta" });
    expect(valores["{contato}"]).toEqual({ tipo: "nome", valor: "Marina" });
    expect(valores["{escritorio}"]).toEqual({ tipo: "nome", valor: "Contábil Aurora" });
    expect(valores["{qtd_1}"]).toEqual({ tipo: "contagem", valor: 2 });
    expect(valores["{valor_1}"]).toEqual({ tipo: "dinheiro", valor: "1625.27" });
    expect(valores["{ncm_1}"]).toEqual({ tipo: "codigo", valor: "73181500" });
  });

  it("descrição nula (NFS-e) vai nula, e a de NF-e vai limpa", () => {
    const nula = montarPedidoDoAviso(base([item({ descricao: null })])).pedido;
    expect(nula.fatos[0]!.descricaoProduto).toBeNull();
    const limpa = montarPedidoDoAviso(base([item({ descricao: "Tinta 7891234567895" })])).pedido;
    expect(limpa.fatos[0]!.descricaoProduto).toBe("Tinta");
  });

  it("passa na guarda de entrada e a reserva preenche com as notas citadas", () => {
    const { pedido, valores } = montarPedidoDoAviso(base([item()]));
    expect(conferirEntrada(pedido, ["Ponte Alta", "Marina", "Contábil Aurora"])).toEqual({
      ok: true,
    });
    const reserva = preencher(textoDeReserva({ ...pedido, tom: "formal" }), valores);
    expect(reserva).toContain("Ponte Alta");
    expect(reserva).toContain("NF-e 18.204 e NF-e 18.211");
    expect(reserva).toContain("Contábil Aurora");
  });

  it("o texto da IA com os marcadores passa na guarda de saída", () => {
    const { pedido } = montarPedidoDoAviso(base([item()]));
    const permitidos = [...new Set(pedido.fatos.flatMap((f) => f.marcadores))];
    const texto =
      "Olá, {cliente}! Nas notas {notas_1} há um ajuste de classificação. Um abraço, {escritorio}.";
    expect(conferirSaida(texto, permitidos, pedido.obrigatorios)).toEqual({ ok: true });
  });

  it("lista de notas passa de oito e o contador de notas vem do total", () => {
    const notas = Array.from({ length: 10 }, (_, i) => ({ rotulo: `NF-e ${i + 1}` }));
    const { valores } = montarPedidoDoAviso(base([item({ notas })]));
    expect(valores["{qtd_1}"]).toEqual({ tipo: "contagem", valor: 10 });
    expect((valores["{notas_1}"] as { valor: string }).valor.endsWith("e mais 2")).toBe(true);
  });
});
