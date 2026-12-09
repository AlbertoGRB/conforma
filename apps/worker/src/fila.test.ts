import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  consumidorDeRotinas,
  definirConsumidor,
  ErroTemporario,
  FILAS,
  iniciarConsumidores,
  processarUmaVez,
  type MensagemDaFila,
  type NomeFila,
  type PortaFila,
} from "./fila.ts";

function filaFalsa(mensagens: MensagemDaFila[]) {
  const feitos: { acao: string; id: number; segundos?: number }[] = [];
  const porta: PortaFila = {
    enviar: async () => 1,
    ler: async (_fila: NomeFila, _vis: number, quantidade: number) =>
      mensagens.splice(0, quantidade),
    apagar: async (_f, id) => void feitos.push({ acao: "apagar", id }),
    arquivar: async (_f, id) => void feitos.push({ acao: "arquivar", id }),
    adiar: async (_f, id, segundos) => void feitos.push({ acao: "adiar", id, segundos }),
  };
  return { porta, feitos };
}

const mensagem = (id: number, conteudo: unknown, tentativas = 1): MensagemDaFila => ({
  id,
  tentativas,
  enfileiradaEm: "2026-11-25T10:00:00Z",
  mensagem: conteudo,
});

const esquema = z.strictObject({ loteId: z.uuid(), idRequisicao: z.string() });
const LOTE = { loteId: "8f14e45f-ceea-4e7a-9f6b-1c2d3e4f5a6b", idRequisicao: "r1" };

describe("FILAS", () => {
  it("traz as oito filas, com avisos (006) e relatorios (007)", () => {
    expect([...FILAS]).toEqual([
      "lotes",
      "analises",
      "cobranca",
      "mensagens",
      "whatsapp_eventos",
      "rotinas",
      "avisos",
      "relatorios",
    ]);
  });
});

describe("processarUmaVez", () => {
  it("apaga a mensagem processada e entrega o conteúdo validado", async () => {
    const { porta, feitos } = filaFalsa([mensagem(1, LOTE)]);
    const recebidos: unknown[] = [];
    const consumidor = definirConsumidor({
      fila: "lotes",
      esquema,
      processar: async (m) => void recebidos.push(m),
    });
    expect(await processarUmaVez(porta, consumidor, () => {})).toBe(1);
    expect(recebidos).toEqual([LOTE]);
    expect(feitos).toEqual([{ acao: "apagar", id: 1 }]);
  });

  it("arquiva a mensagem inválida sem chamar o processamento", async () => {
    const { porta, feitos } = filaFalsa([mensagem(2, { loteId: "nao-e-uuid" })]);
    let chamou = false;
    const consumidor = definirConsumidor({
      fila: "lotes",
      esquema,
      processar: async () => void (chamou = true),
    });
    await processarUmaVez(porta, consumidor, () => {});
    expect(chamou).toBe(false);
    expect(feitos).toEqual([{ acao: "arquivar", id: 2 }]);
  });

  it("adia no erro temporário e arquiva no erro permanente", async () => {
    const { porta, feitos } = filaFalsa([mensagem(3, LOTE), mensagem(4, LOTE)]);
    let vez = 0;
    const consumidor = definirConsumidor({
      fila: "lotes",
      esquema,
      quantidade: 2,
      processar: async () => {
        vez += 1;
        if (vez === 1) throw new ErroTemporario("asaas fora", 45);
        throw new Error("quebrou");
      },
    });
    await processarUmaVez(porta, consumidor, () => {});
    expect(feitos).toEqual([
      { acao: "adiar", id: 3, segundos: 45 },
      { acao: "arquivar", id: 4 },
    ]);
  });

  it("arquiva a mensagem que passou do número de tentativas", async () => {
    const { porta, feitos } = filaFalsa([mensagem(5, LOTE, 6)]);
    const consumidor = definirConsumidor({ fila: "lotes", esquema, processar: async () => {} });
    await processarUmaVez(porta, consumidor, () => {});
    expect(feitos).toEqual([{ acao: "arquivar", id: 5 }]);
  });

  it("o log leva só fila, id e motivo, nunca o conteúdo", async () => {
    const CPF = "123.456.789-09";
    const { porta } = filaFalsa([mensagem(6, { ...LOTE, cpf: CPF }), mensagem(7, LOTE)]);
    const linhas: string[] = [];
    const consumidor = definirConsumidor({
      fila: "lotes",
      esquema,
      quantidade: 2,
      processar: async () => {
        throw new Error(`falhou com ${CPF}`);
      },
    });
    await processarUmaVez(porta, consumidor, (evento, campos) =>
      linhas.push(JSON.stringify({ evento, ...campos })),
    );
    expect(linhas.join("\n")).not.toContain(CPF);
    expect(linhas.join("\n")).not.toContain("falhou com");
    expect(linhas).toHaveLength(2);
  });
});

describe("rotinas", () => {
  const esquemaRotina = z.object({ rotina: z.string() });

  it("chama a rotina pelo nome", async () => {
    const { porta, feitos } = filaFalsa([mensagem(8, { rotina: "apagar_xml_vencido" })]);
    const chamadas: string[] = [];
    const consumidor = consumidorDeRotinas(
      { apagar_xml_vencido: async () => void chamadas.push("apagar_xml_vencido") },
      esquemaRotina,
    );
    await processarUmaVez(porta, consumidor, () => {});
    expect(chamadas).toEqual(["apagar_xml_vencido"]);
    expect(feitos).toEqual([{ acao: "apagar", id: 8 }]);
  });

  it("arquiva a rotina desconhecida", async () => {
    const { porta, feitos } = filaFalsa([mensagem(9, { rotina: "nao_existe" })]);
    await processarUmaVez(porta, consumidorDeRotinas({}, esquemaRotina), () => {});
    expect(feitos).toEqual([{ acao: "arquivar", id: 9 }]);
  });
});

describe("iniciarConsumidores", () => {
  it("lê até esvaziar e para quando pedido", async () => {
    const { porta, feitos } = filaFalsa([mensagem(10, LOTE), mensagem(11, LOTE)]);
    const consumidor = definirConsumidor({ fila: "lotes", esquema, processar: async () => {} });
    const laco = iniciarConsumidores(porta, [consumidor], () => {}, { intervaloMs: 5 });
    await new Promise((ok) => setTimeout(ok, 30));
    await laco.parar();
    expect(feitos.map((f) => f.id)).toEqual([10, 11]);
  });
});
