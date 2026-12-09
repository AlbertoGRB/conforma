import { describe, expect, it } from "vitest";
import {
  conferirEntrada,
  conferirSaida,
  preencher,
  textoDeReserva,
  type Marcador,
  type PedidoDeTexto,
  type TipoTexto,
  type Tom,
  type ValorMarcador,
} from "./index.ts";

const pedido = (extra: Partial<PedidoDeTexto> = {}): PedidoDeTexto => ({
  tipo: "aviso_cliente",
  tom: "proximo",
  obrigatorios: ["{cliente}", "{escritorio}"],
  fatos: [
    {
      codigo: "NCM_AUSENTE",
      titulo: "NCM não informado",
      orientacao: "Informe o NCM do produto na nota.",
      campos: ["NCM"],
      marcadores: ["{valor_1}", "{nota_1}"],
      descricaoProduto: "Caneta esferográfica azul",
    },
  ],
  ...extra,
});

const comDescricao = (descricaoProduto: string) =>
  pedido({
    fatos: [{ ...pedido().fatos[0]!, descricaoProduto }],
  });

describe("conferirSaida", () => {
  const permitidos: Marcador[] = ["{valor_1}", "{nota_1}"];
  const obrigatorios: Marcador[] = ["{cliente}", "{escritorio}"];
  const conferir = (texto: string) => conferirSaida(texto, permitidos, obrigatorios);
  const base = (meio: string) => `Olá, {cliente}! ${meio} Um abraço, {escritorio}.`;

  it.each([
    ["R$ 12,50", "motivo digito"],
    ["3 notas", "motivo digito"],
    ["nota 18.201", "motivo digito"],
    ["doze reais", "numero_por_extenso"],
    ["dois ajustes", "numero_por_extenso"],
  ])("recusa %s", (trecho) => {
    expect(conferir(base(`Ajuste ${trecho} agora.`)).ok).toBe(false);
  });

  it("diz o motivo certo para dígito e para número por extenso", () => {
    expect(conferir(base("Pague R$ 12,50."))).toEqual({ ok: false, motivo: "digito" });
    expect(conferir(base("São doze reais."))).toEqual({ ok: false, motivo: "numero_por_extenso" });
  });

  it.each(["mil", "zero", "três", "duas", "centavos", "milhões"])(
    "recusa o número por extenso %s",
    (palavra) => {
      expect(conferir(base(`Foram ${palavra} itens.`)).ok).toBe(false);
    },
  );

  it.each([
    "Um ajuste resolve.",
    "Confira o primeiro item.",
    "Uma nota ficou sem NCM.",
    "O total é {valor_1} e a nota é {nota_1}.",
  ])("deixa passar %s", (trecho) => {
    expect(conferir(base(trecho))).toEqual({ ok: true });
  });

  it("recusa marcador desconhecido", () => {
    expect(conferir(base("O total é {valor_9}."))).toEqual({
      ok: false,
      motivo: "marcador_desconhecido",
    });
  });

  it("recusa marcador obrigatório ausente", () => {
    expect(conferir("Olá! Um abraço, {escritorio}.")).toEqual({
      ok: false,
      motivo: "marcador_ausente",
    });
  });

  it("recusa chave solta, texto vazio, texto longo, link e e-mail", () => {
    expect(conferir(base("Veja {valor_1")).ok).toBe(false);
    expect(conferir("   ")).toEqual({ ok: false, motivo: "texto_vazio" });
    expect(conferir(base("a".repeat(1300)))).toEqual({ ok: false, motivo: "texto_longo" });
    expect(conferir(base("Veja https://exemplo.test")).ok).toBe(false);
    expect(conferir(base("Escreva para a@b.co")).ok).toBe(false);
  });
});

describe("conferirEntrada", () => {
  it("deixa passar um pedido só com fatos e marcadores", () => {
    expect(conferirEntrada(pedido(), ["Maria da Silva"])).toEqual({ ok: true });
  });

  it.each([
    ["CPF com máscara", "Cliente 123.456.789-09 sem NCM", "cpf"],
    ["CPF sem máscara", "Cliente 12345678909 sem NCM", "cpf_ou_telefone"],
    ["CNPJ com máscara", "Empresa 11.222.333/0001-81 sem NCM", "cnpj"],
    ["CNPJ sem máscara", "Empresa 11222333000181 sem NCM", "cnpj"],
    ["CNPJ alfanumérico", "Empresa 12ABC34501DE35 sem NCM", "cnpj"],
    ["e-mail", "Fale com maria@exemplo.test sobre a caneta", "email"],
    ["telefone com DDD e hífen", "Ligue (11) 98765-4321 para a caneta", "cpf_ou_telefone"],
    ["telefone com +55", "Ligue +55 11 98765-4321 para a caneta", "cpf_ou_telefone"],
    ["telefone fixo sem máscara", "Ligue 1132104567 para a caneta", "cpf_ou_telefone"],
  ])("recusa %s", (_nome, descricao, motivo) => {
    expect(conferirEntrada(comDescricao(descricao), [])).toEqual({ ok: false, motivo });
  });

  it("recusa o nome de um contato no meio da descrição, sem ligar para acento ou caixa", () => {
    const resultado = conferirEntrada(comDescricao("Presente para JOÃO Pereira de Souza"), [
      "Joao pereira",
    ]);
    expect(resultado).toEqual({ ok: false, motivo: "nome_conhecido" });
  });

  it("não confunde um nome curto com pedaço de outra palavra", () => {
    expect(conferirEntrada(comDescricao("Camisa Marinha"), ["Ana"])).toEqual({ ok: true });
  });

  it("o motivo nunca carrega o dado achado", () => {
    const resultado = conferirEntrada(comDescricao("CPF 123.456.789-09"), []);
    expect(JSON.stringify(resultado)).not.toContain("123");
  });

  it("recusa marcador mal formado e descrição grande demais", () => {
    expect(conferirEntrada(pedido({ obrigatorios: ["{Cliente}"] }), [])).toEqual({
      ok: false,
      motivo: "marcador_malformado",
    });
    expect(conferirEntrada(comDescricao("a".repeat(301)), [])).toEqual({
      ok: false,
      motivo: "descricao_longa",
    });
  });
});

describe("preencher", () => {
  const valores = {
    "{cliente}": { tipo: "nome", valor: "Padaria Pão Quente" },
    "{total}": { tipo: "dinheiro", valor: "1234.5" },
    "{minimo}": { tipo: "dinheiro", valor: "0.075" },
    "{grande}": { tipo: "dinheiro", valor: "1234567.89" },
    "{notas}": { tipo: "contagem", valor: 1200 },
    "{prazo}": { tipo: "data", valor: "2026-11-24" },
    "{ncm}": { tipo: "codigo", valor: "8517.62.00" },
  } as Record<Marcador, ValorMarcador>;

  it("preenche dinheiro, contagem, data, código e nome no formato pt-BR", () => {
    const texto = "{cliente}: {total}, {minimo}, {grande}, {notas} notas até {prazo}, NCM {ncm}.";
    expect(preencher(texto, valores)).toBe(
      "Padaria Pão Quente: R$ 1.234,50, R$ 0,08, R$ 1.234.567,89, 1.200 notas até 24/11/2026, NCM 8517.62.00.",
    );
  });

  it("não expande marcador que veio dentro de um valor", () => {
    const resultado = preencher("{cliente}", {
      "{cliente}": { tipo: "nome", valor: "{total}" },
      "{total}": { tipo: "dinheiro", valor: "1" },
    });
    expect(resultado).toBe("{total}");
  });

  it("falha, sem revelar valor, quando falta o valor de um marcador", () => {
    expect(() => preencher("{sumiu}", {})).toThrow("{sumiu}");
  });
});

describe("textoDeReserva", () => {
  const tipos: TipoTexto[] = ["aviso_cliente", "resumo_manha", "pedido_notas"];
  const tons: Tom[] = ["formal", "proximo"];

  for (const tipo of tipos) {
    for (const tom of tons) {
      it(`${tipo} em tom ${tom}: traz os obrigatórios e passa na guarda de marcadores`, () => {
        const p = pedido({ tipo, tom });
        const texto = textoDeReserva(p);
        for (const m of p.obrigatorios) expect(texto).toContain(m);
        const desconhecidos = (texto.match(/\{[^{}\s]*\}/g) ?? []).filter(
          (m) => !p.obrigatorios.includes(m as Marcador),
        );
        expect(desconhecidos).toEqual([]);
        expect(texto.trim().length).toBeGreaterThan(20);
      });
    }
  }

  it("lista os fatos do aviso e do resumo, mas não do pedido de notas", () => {
    expect(textoDeReserva(pedido())).toContain("NCM não informado: Informe o NCM");
    expect(textoDeReserva(pedido({ tipo: "pedido_notas" }))).not.toContain("NCM não informado");
  });

  it("usa a variação formal e a próxima", () => {
    expect(textoDeReserva(pedido({ tom: "formal" }))).toContain("Prezado(a) {cliente}");
    expect(textoDeReserva(pedido({ tom: "proximo" }))).toContain("Olá, {cliente}!");
  });

  it("sem fatos usa o texto curto e não deixa marcador de fora", () => {
    const texto = textoDeReserva(pedido({ fatos: [], obrigatorios: ["{cliente}", "{extra}"] }));
    expect(texto).toContain("{cliente}");
    expect(texto).toContain("Referência: {extra}");
  });
});
