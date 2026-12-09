import { lerNota } from "@conforma/dominio/nota";
import type { NotaLida } from "@conforma/dominio/nota";
import { describe, expect, it } from "vitest";
import { lerAmostra } from "../../../../packages/dominio/src/nota/amostras/ler-amostra.ts";
import { motorFalso } from "../../../../packages/dominio/src/analise/testes/motor-falso.ts";
import { ErroTemporario, type PortaFila, type Registrador } from "../fila.ts";
import { concorrenciaDaAnalise } from "./index.ts";
import type { AnaliseParaGravar, ContextoDoWorker, RepositorioDeAnalise } from "./portas.ts";
import { criarServicoDeAnalise, ESPERAS_DO_MOTOR, esquemaDaAnalise } from "./servico.ts";

const ESCRITORIO = "11111111-1111-4111-8111-111111111111";
const NOTA = "22222222-2222-4222-8222-222222222222";
const CNPJ_SECRETO = "11222333000181";

function nota(arquivo: string): NotaLida {
  const l = lerNota(lerAmostra("sinteticas", arquivo));
  if (l.tipo !== "nota") throw new Error("amostra ilegível");
  return { ...l.nota, ambiente: "producao" };
}

function contexto(extra: Partial<ContextoDoWorker> = {}): ContextoDoWorker {
  return {
    nota: {
      id: NOTA,
      escritorioId: ESCRITORIO,
      clienteId: "33333333-3333-4333-8333-333333333333",
      situacao: "lida",
      caminhoXml: "a/b.xml",
      xmlApagadoEm: null,
      versaoLeitor: "2.0.0",
      lida: nota("nota-18301-cbs-errada.xml"),
    },
    clienteSituacao: "ativo",
    contaSituacao: "ativa",
    cAtivSN: null,
    aliquotasSimples: null,
    referencia: null,
    referencia2027: null,
    leiauteAnterior: null,
    ...extra,
  };
}

function montar(
  ctx: ContextoDoWorker | null = contexto(),
  opcoes: { indisponivel?: boolean; jaExiste?: boolean } = {},
) {
  const gravadas: AnaliseParaGravar[] = [];
  const logs: string[] = [];
  const enviadas: Record<string, unknown>[] = [];
  const motor = motorFalso(opcoes.indisponivel ? { indisponivel: true } : {});
  const repositorio: RepositorioDeAnalise = {
    contexto: async () => ctx,
    gravar: async (_e, _n, analise) => {
      gravadas.push(analise);
      return !opcoes.jaExiste;
    },
    notasSemAnalise: async () => [{ notaId: NOTA, escritorioId: ESCRITORIO }],
    recalcularNumeracao: async () => 2,
    avaliarClientesSemNota: async () => 1,
  };
  const fila = {
    enviar: async (_f: string, m: Record<string, unknown>) => {
      enviadas.push(m);
      return 1;
    },
  } as unknown as PortaFila;
  const log: Registrador = (evento, campos) => logs.push(JSON.stringify({ evento, ...campos }));
  const servico = criarServicoDeAnalise({
    repositorio,
    leitor: { ler: async () => "<nota/>" },
    motor: () => motor,
    fila,
    agora: () => new Date("2026-11-25T12:00:00Z"),
    log,
  });
  return { servico, gravadas, logs, enviadas, motor };
}

const mensagem = { notaId: NOTA, escritorioId: ESCRITORIO, idRequisicao: "req-1" };

describe("consumidor da análise", () => {
  it("analisa e grava com a chave de versão e o hash da entrada", async () => {
    const { servico, gravadas } = montar();
    expect(await servico.processar(mensagem, 1)).toBe("gravada");
    expect(gravadas).toHaveLength(1);
    const g = gravadas[0] as Record<string, unknown>;
    expect(g["resultado"]).toBe("com_pendencia");
    expect(g["versaoRegras"]).toBe("1.0.0");
    expect(g["entradaHash"]).toMatch(/^[0-9a-f]{64}$/);
    expect(String(g["versaoMotorChave"])).toContain("rr=");
    const p = (g["pendencias"] as { codigo: string; impactoCentavos: unknown }[])[0];
    expect(p?.codigo).toBe("cbs_diferente");
    expect(() => JSON.stringify(g)).not.toThrow();
  });

  it("analisar de novo a mesma entrada não duplica: o banco devolve que já existia", async () => {
    const { servico } = montar(contexto(), { jaExiste: true });
    expect(await servico.processar(mensagem, 1)).toBe("ja_existia");
  });

  it("motor fora do ar devolve a mensagem à fila com espera crescente e não grava", async () => {
    const { servico, gravadas } = montar(contexto(), { indisponivel: true });
    for (const [i, espera] of ESPERAS_DO_MOTOR.entries()) {
      const erro = await servico.processar(mensagem, i + 1).catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(ErroTemporario);
      expect((erro as ErroTemporario).esperaSegundos).toBe(espera);
    }
    const alem = await servico.processar(mensagem, 20).catch((e: unknown) => e);
    expect((alem as ErroTemporario).esperaSegundos).toBe(480);
    expect(gravadas).toHaveLength(0);
  });

  it("cliente pausado não gasta o motor", async () => {
    const { servico, gravadas, motor } = montar(contexto({ clienteSituacao: "pausado" }));
    expect(await servico.processar(mensagem, 1)).toBe("pulada_cliente");
    expect(gravadas).toHaveLength(0);
    expect(motor.chamadas).toEqual([]);
  });

  it.each(["suspensa", "cancelada"])("conta %s não grava", async (contaSituacao) => {
    const { servico, gravadas, motor } = montar(contexto({ contaSituacao }));
    expect(await servico.processar(mensagem, 1)).toBe("pulada_conta");
    expect(gravadas).toHaveLength(0);
    expect(motor.chamadas).toEqual([]);
  });

  it("nota que não está lida ou sumiu é pulada", async () => {
    const c = contexto();
    c.nota.situacao = "cancelada";
    expect(await montar(c).servico.processar(mensagem, 1)).toBe("pulada_nota");
    expect(await montar(null).servico.processar(mensagem, 1)).toBe("nota_sumiu");
    expect(await montar(contexto()).servico.processar({ ...mensagem, escritorioId: NOTA }, 1)).toBe(
      "nota_sumiu",
    );
  });

  it("XML apagado marca o leiaute como herdado quando a análise anterior o conferiu", async () => {
    const c = contexto({ leiauteAnterior: "ok" });
    c.nota.xmlApagadoEm = "2026-11-01T00:00:00Z";
    const { servico, gravadas } = montar(c);
    await servico.processar(mensagem, 1);
    expect((gravadas[0]?.["conferencias"] as { leiaute: string }).leiaute).toBe("herdado");
  });

  it("sonda de log: nada da nota, do XML ou do CNPJ aparece, só id, código e contagem", async () => {
    const c = contexto();
    c.nota.lida = { ...c.nota.lida, emitente: { ...c.nota.lida.emitente, cnpj: CNPJ_SECRETO } };
    const { servico, logs } = montar(c);
    await servico.processar(mensagem, 1);
    const tudo = logs.join("\n");
    expect(tudo).toContain("analise_feita");
    expect(tudo).not.toContain(CNPJ_SECRETO);
    expect(tudo).not.toContain(c.nota.lida.chave);
    expect(tudo).not.toContain(c.nota.lida.emitente.razaoSocial);
    expect(tudo).not.toContain("<nota/>");
  });
});

describe("rotinas e mensagem", () => {
  it("a varredura enfileira as notas sem análise", async () => {
    const { servico, enviadas, logs } = montar();
    await servico.rotinas["varrer_analises"]?.({
      idMensagem: 7,
      tentativas: 1,
      log: (e) => logs.push(e),
    });
    expect(enviadas).toEqual([
      { notaId: NOTA, escritorioId: ESCRITORIO, idRequisicao: "varredura-7" },
    ]);
  });

  it("numeração e cliente sem nota chamam o banco", async () => {
    const { servico, logs } = montar();
    const c = { idMensagem: 1, tentativas: 1, log: (e: string) => logs.push(e) };
    await servico.rotinas["conferir_numeracao"]?.(c);
    await servico.rotinas["conferir_cliente_sem_nota"]?.(c);
    expect(logs).toEqual(["numeracao_conferida", "cliente_sem_nota_conferido"]);
  });

  it("a mensagem é estrita", () => {
    expect(esquemaDaAnalise.safeParse(mensagem).success).toBe(true);
    expect(esquemaDaAnalise.safeParse({ ...mensagem, xml: "x" }).success).toBe(false);
    expect(esquemaDaAnalise.safeParse({ ...mensagem, motivo: "outro" }).success).toBe(false);
  });

  it("a concorrência vem de ANALISE_CONCORRENCIA, com 8 por padrão", () => {
    expect(concorrenciaDaAnalise({})).toBe(8);
    expect(concorrenciaDaAnalise({ ANALISE_CONCORRENCIA: "3" })).toBe(3);
    expect(concorrenciaDaAnalise({ ANALISE_CONCORRENCIA: "0" })).toBe(8);
    expect(concorrenciaDaAnalise({ ANALISE_CONCORRENCIA: "abc" })).toBe(8);
  });
});
