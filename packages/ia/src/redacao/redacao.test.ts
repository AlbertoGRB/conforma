import { beforeEach, describe, expect, it } from "vitest";
import type { Marcador, PedidoDeTexto, ValorMarcador } from "@conforma/dominio/redacao";
import { criarFalsasDaRedacao, type FalsasDaRedacao } from "../testes/index.ts";
import { redigirComGuardas } from "./index.ts";

const ESCRITORIO = "11111111-1111-4111-8111-111111111111";

const pedido: PedidoDeTexto = {
  tipo: "aviso_cliente",
  tom: "formal",
  obrigatorios: ["{cliente}", "{escritorio}"],
  fatos: [
    {
      codigo: "NCM_AUSENTE",
      titulo: "NCM não informado",
      orientacao: "Informe o NCM do produto na nota.",
      campos: ["NCM"],
      marcadores: ["{notas}", "{valor_1}"],
      descricaoProduto: "Caneta esferográfica azul",
    },
  ],
};

const valores = {
  "{cliente}": { tipo: "nome", valor: "Padaria Pão Quente" },
  "{escritorio}": { tipo: "nome", valor: "Contábil Aurora" },
  "{notas}": { tipo: "contagem", valor: 3 },
  "{valor_1}": { tipo: "dinheiro", valor: "1234.5" },
} as Record<Marcador, ValorMarcador>;

let falsas: FalsasDaRedacao;
beforeEach(() => {
  falsas = criarFalsasDaRedacao();
});

const redigir = () => redigirComGuardas(falsas, pedido, valores, ESCRITORIO);

describe("redigirComGuardas", () => {
  it("com a IA ok, devolve o texto da IA com os valores preenchidos e registra os tokens", async () => {
    falsas.responder(
      "Olá, {cliente}! Vimos {notas} notas somando {valor_1}. Um abraço, {escritorio}.",
    );
    const r = await redigir();
    expect(r).toEqual({
      texto:
        "Olá, Padaria Pão Quente! Vimos 3 notas somando R$ 1.234,50. Um abraço, Contábil Aurora.",
      origem: "ia",
      motivo: null,
      modelo: "gpt-5.4-mini",
    });
    expect(falsas.estado.tokens).toEqual({ entrada: 120, saida: 40 });
    expect(falsas.estado.textosReservados).toBe(1);
    expect(falsas.estado.reservasRegistradas).toBe(0);
  });

  it("aplica o tom da configuração do escritório ao pedido", async () => {
    falsas.estado.config = { ligada: true, tom: "proximo" };
    await redigir();
    expect(falsas.estado.pedidosParaIa[0]?.tom).toBe("proximo");
  });

  it("IA desligada: texto de reserva, sem chamar a IA", async () => {
    falsas.estado.config = { ligada: false, tom: "formal" };
    const r = await redigir();
    expect(r).toMatchObject({ origem: "reserva", motivo: "desligada", modelo: null });
    expect(r.texto).toContain("Prezado(a) Padaria Pão Quente");
    expect(r.texto).not.toMatch(/[{}]/);
    expect(falsas.redatorFalso.redigir).not.toHaveBeenCalled();
    expect(falsas.estado.reservasRegistradas).toBe(1);
  });

  it("sem chave: texto de reserva", async () => {
    const r = await redigirComGuardas({ ...falsas, redator: null }, pedido, valores, ESCRITORIO);
    expect(r).toMatchObject({ origem: "reserva", motivo: "sem_chave" });
  });

  it("teto do mês: o texto 2.001 vem da reserva e a IA não é chamada", async () => {
    falsas.estado.textosReservados = 2000;
    const r = await redigir();
    expect(r).toMatchObject({ origem: "reserva", motivo: "teto_mensal" });
    expect(falsas.redatorFalso.redigir).not.toHaveBeenCalled();
  });

  it("o texto 2.000 ainda é da IA e o seguinte já não é", async () => {
    falsas.estado.textosReservados = 1999;
    expect((await redigir()).origem).toBe("ia");
    expect((await redigir()).motivo).toBe("teto_mensal");
  });

  it("limite de 60 por minuto: reserva", async () => {
    falsas.estado.limiteEsgotado = true;
    expect(await redigir()).toMatchObject({ origem: "reserva", motivo: "limite_por_minuto" });
    expect(falsas.redatorFalso.redigir).not.toHaveBeenCalled();
  });

  it("tempo esgotado: reserva, sem nova tentativa", async () => {
    falsas.redatorFalso.redigir.mockImplementation(() => new Promise(() => {}));
    const r = await redigir();
    expect(r).toMatchObject({ origem: "reserva", motivo: "tempo_esgotado" });
    expect(falsas.redatorFalso.redigir).toHaveBeenCalledTimes(1);
  });

  it("IA fora do ar: reserva, e o erro da IA não vaza para o log", async () => {
    falsas.redatorFalso.redigir.mockRejectedValue(new Error("falha com Padaria Pão Quente"));
    const r = await redigir();
    expect(r).toMatchObject({ origem: "reserva", motivo: "ia_indisponivel" });
    expect(falsas.estado.linhasDeLog.join("")).not.toContain("Padaria");
  });

  it.each([
    ["R$ 12,50", "digito"],
    ["3 notas", "digito"],
    ["doze reais", "numero_por_extenso"],
    ["dois ajustes", "numero_por_extenso"],
  ])("texto da IA com %s é recusado e entra a reserva", async (trecho, motivo) => {
    falsas.responder(`Olá, {cliente}! Há ${trecho} a ajustar. Um abraço, {escritorio}.`);
    const r = await redigir();
    expect(r).toMatchObject({ origem: "reserva", motivo: `saida_recusada:${motivo}` });
    expect(r.texto).not.toContain(trecho);
    expect(falsas.estado.tokens).toEqual({ entrada: 120, saida: 40 });
    expect(falsas.estado.reservasRegistradas).toBe(1);
  });

  it("marcador desconhecido ou obrigatório ausente é recusado", async () => {
    falsas.responder("Olá, {cliente}! Total {valor_9}. Um abraço, {escritorio}.");
    expect((await redigir()).motivo).toBe("saida_recusada:marcador_desconhecido");
    falsas.responder("Olá! Um abraço, {escritorio}.");
    expect((await redigir()).motivo).toBe("saida_recusada:marcador_ausente");
  });

  it("dado pessoal no pedido: a IA nem é chamada", async () => {
    const comCpf = {
      ...pedido,
      fatos: [{ ...pedido.fatos[0]!, descricaoProduto: "Presente CPF 123.456.789-09" }],
    };
    const r = await redigirComGuardas(falsas, comCpf, valores, ESCRITORIO);
    expect(r).toMatchObject({ origem: "reserva", motivo: "entrada_recusada:cpf" });
    expect(falsas.redatorFalso.redigir).not.toHaveBeenCalled();
  });

  it("nome de contato do escritório no meio da descrição: a IA nem é chamada", async () => {
    falsas.estado.nomes = ["Joana Prado"];
    const comNome = {
      ...pedido,
      fatos: [{ ...pedido.fatos[0]!, descricaoProduto: "Presente da Joana Prado" }],
    };
    const r = await redigirComGuardas(falsas, comNome, valores, ESCRITORIO);
    expect(r.motivo).toBe("entrada_recusada:nome_conhecido");
    expect(falsas.redatorFalso.redigir).not.toHaveBeenCalled();
  });

  it("nome que vai entrar como valor do marcador também é barrado na entrada", async () => {
    const comNome = {
      ...pedido,
      fatos: [{ ...pedido.fatos[0]!, descricaoProduto: "Compra da Padaria Pão Quente" }],
    };
    const r = await redigirComGuardas(falsas, comNome, valores, ESCRITORIO);
    expect(r.motivo).toBe("entrada_recusada:nome_conhecido");
  });

  it("banco fora do ar: reserva, nunca erro", async () => {
    falsas.estado.contaForaDoAr = true;
    expect(await redigir()).toMatchObject({ origem: "reserva", motivo: "erro_interno" });
  });

  it("falta de valor para um marcador do pedido é erro de quem chama", async () => {
    const incompleto = { ...valores } as Partial<Record<Marcador, ValorMarcador>>;
    delete incompleto["{notas}"];
    await expect(
      redigirComGuardas(falsas, pedido, incompleto as Record<Marcador, ValorMarcador>, ESCRITORIO),
    ).rejects.toThrow("{notas}");
  });

  it("o log não leva texto, pedido nem nome", async () => {
    falsas.responder("Olá, {cliente}! Um abraço, {escritorio}.");
    await redigir();
    const log = falsas.estado.linhasDeLog.join("\n");
    expect(log).toContain("ia_texto");
    expect(log).not.toContain("Padaria");
    expect(log).not.toContain("Olá");
  });
});
