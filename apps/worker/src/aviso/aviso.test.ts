import { serializarLog } from "@conforma/dominio/log";
import type { MensagemNova } from "@conforma/dominio/mensagem";
import { describe, expect, it } from "vitest";
import { processarUmaVez, type NomeFila, type PortaFila } from "../fila.ts";
import { montarComDependencias } from "./index.ts";
import type { AvisoParado, ContextoDoEnvio, RepositorioDoAviso } from "./portas.ts";

const AVISO = "a0a0a0a0-a0a0-40a0-80a0-000000000001";
const ESCRITORIO = "e0e0e0e0-e0e0-40e0-80e0-000000000001";
const CONTATO = "c1c1c1c1-c1c1-41c1-81c1-000000000001";
const TEXTO = "Texto sintético do aviso com Cliente Fictício Ltda";
const ASSUNTO = "Assunto sintético do aviso";
const AGORA = new Date("2026-11-25T12:00:00.000Z");

function montar() {
  const estado = {
    aviso: {
      avisoId: AVISO,
      escritorioId: ESCRITORIO,
      situacao: "pedido",
      mensagemId: null,
      contatoId: CONTATO,
      canalPedido: "whatsapp",
      assunto: ASSUNTO,
      texto: TEXTO,
    } as ContextoDoEnvio & { motivoFalha?: string },
    mensagens: new Map<string, MensagemNova>(),
    chamadasAoMensageiro: 0,
    falhaNoMensageiro: false,
    ligacoesQueFalham: 0,
    parados: [] as AvisoParado[],
    fila: [] as { fila: NomeFila; mensagem: Record<string, unknown> }[],
    adiadas: 0,
    arquivadas: 0,
    linhas: [] as string[],
  };

  const repo: RepositorioDoAviso = {
    contextoDoEnvio: async (id) => (id === estado.aviso.avisoId ? { ...estado.aviso } : null),
    mensagemDoAviso: async () => [...estado.mensagens.keys()][0] ?? null,
    ligar: async (_aviso, mensagemId) => {
      if (estado.ligacoesQueFalham > 0) {
        estado.ligacoesQueFalham -= 1;
        return false;
      }
      Object.assign(estado.aviso, { mensagemId, situacao: "enfileirado", texto: null });
      return true;
    },
    marcarFalhou: async (_id, motivo) => {
      Object.assign(estado.aviso, { situacao: "falhou", texto: null, motivoFalha: motivo });
      return true;
    },
    semMensagem: async () => estado.parados,
  };
  const mensageiro = {
    enfileirar: async (m: MensagemNova) => {
      estado.chamadasAoMensageiro += 1;
      if (estado.falhaNoMensageiro) throw new Error("fora do ar");
      const id = `d1d1d1d1-d1d1-41d1-81d1-00000000000${estado.mensagens.size + 1}`;
      estado.mensagens.set(id, m);
      return { mensagemId: id };
    },
  };
  const log = (evento: string, campos: Record<string, unknown> = {}) => {
    estado.linhas.push(serializarLog({ evento, ...campos }));
  };
  const fila: PortaFila = {
    enviar: async (nome, mensagem) => {
      estado.fila.push({ fila: nome, mensagem });
      return estado.fila.length;
    },
    ler: async () => [],
    apagar: async () => {},
    arquivar: async () => {
      estado.arquivadas += 1;
    },
    adiar: async () => {
      estado.adiadas += 1;
    },
  };
  const modulo = montarComDependencias({ repo, mensageiro, fila, agora: () => AGORA, log });
  const consumidor = modulo.consumidores[0]!;

  /** Entrega uma mensagem da fila `avisos` ao consumidor, como o laço do worker faria. */
  async function entregar(mensagem: unknown = mensagemDaFila) {
    const filaDeTeste: PortaFila = {
      ...fila,
      ler: async () => [{ id: 1, tentativas: 1, enfileiradaEm: AGORA.toISOString(), mensagem }],
    };
    await processarUmaVez(filaDeTeste, consumidor, log);
  }
  return { estado, modulo, entregar };
}

const mensagemDaFila = { avisoId: AVISO, escritorioId: ESCRITORIO, idRequisicao: "req-1" };

describe("consumidor da fila avisos", () => {
  it("entrega ao Mensageiro com a chave aviso:id, liga e apaga o texto", async () => {
    const t = montar();
    await t.entregar();
    const [mensagem] = [...t.estado.mensagens.values()];
    expect(mensagem).toMatchObject({
      tipo: "aviso_cliente",
      destino: { contatoId: CONTATO },
      preferencia: "whatsapp",
      assunto: ASSUNTO,
      texto: TEXTO,
      chaveDeduplicacao: `aviso:${AVISO}`,
    });
    expect(t.estado.aviso).toMatchObject({ situacao: "enfileirado", texto: null });
  });

  it("a mesma mensagem da fila duas vezes cria uma mensagem só", async () => {
    const t = montar();
    await t.entregar();
    await t.entregar();
    expect(t.estado.mensagens.size).toBe(1);
    expect(t.estado.chamadasAoMensageiro).toBe(1);
  });

  it("falha entre criar a mensagem e ligar não duplica", async () => {
    const t = montar();
    t.estado.ligacoesQueFalham = 1;
    await t.entregar();
    expect(t.estado.adiadas).toBe(1);
    expect(t.estado.aviso.situacao).toBe("pedido");
    await t.entregar();
    expect(t.estado.mensagens.size).toBe(1);
    expect(t.estado.chamadasAoMensageiro).toBe(1);
    expect(t.estado.aviso.situacao).toBe("enfileirado");
  });

  it("contato removido vira falhou, sem repetir, e apaga o texto", async () => {
    const t = montar();
    t.estado.aviso.contatoId = null;
    await t.entregar();
    expect(t.estado.aviso).toMatchObject({
      situacao: "falhou",
      motivoFalha: "contato_removido",
      texto: null,
    });
    expect(t.estado.adiadas + t.estado.arquivadas).toBe(0);
    expect(t.estado.chamadasAoMensageiro).toBe(0);
  });

  it("falha do Mensageiro é temporária: a mensagem volta para a fila", async () => {
    const t = montar();
    t.estado.falhaNoMensageiro = true;
    await t.entregar();
    expect(t.estado.adiadas).toBe(1);
    expect(t.estado.aviso.situacao).toBe("pedido");
  });

  it("aviso que não existe, de outro escritório ou já tratado só termina", async () => {
    const t = montar();
    await t.entregar({ ...mensagemDaFila, avisoId: "a9a9a9a9-a9a9-49a9-89a9-000000000009" });
    await t.entregar({ ...mensagemDaFila, escritorioId: "e9e9e9e9-e9e9-49e9-89e9-000000000009" });
    t.estado.aviso.situacao = "enfileirado";
    await t.entregar();
    expect(t.estado.chamadasAoMensageiro).toBe(0);
    expect(t.estado.adiadas + t.estado.arquivadas).toBe(0);
  });

  it("mensagem fora do formato vai para o arquivo", async () => {
    const t = montar();
    await t.entregar({ ...mensagemDaFila, texto: "extra" });
    expect(t.estado.arquivadas).toBe(1);
    expect(t.estado.chamadasAoMensageiro).toBe(0);
  });
});

describe("rotina varrer_avisos", () => {
  const parado = (minutos: number): AvisoParado => ({
    avisoId: AVISO,
    escritorioId: ESCRITORIO,
    idRequisicao: "req-1",
    criadoEm: new Date(AGORA.getTime() - minutos * 60_000),
  });

  it("reenfileira o que passa de 2 minutos e fecha o que passa de 24 horas", async () => {
    const t = montar();
    const varrer = t.modulo.rotinas.varrer_avisos!;
    const ctx = { idMensagem: 1, tentativas: 1, log: () => {} };

    t.estado.parados = [parado(1)];
    await varrer(ctx);
    expect(t.estado.fila).toHaveLength(0);

    t.estado.parados = [parado(5)];
    await varrer(ctx);
    expect(t.estado.fila).toEqual([{ fila: "avisos", mensagem: mensagemDaFila }]);
    expect(t.estado.aviso.situacao).toBe("pedido");

    t.estado.parados = [parado(25 * 60)];
    await varrer(ctx);
    expect(t.estado.fila).toHaveLength(1);
    expect(t.estado.aviso).toMatchObject({
      situacao: "falhou",
      motivoFalha: "nao_enfileirado",
      texto: null,
    });
  });
});

describe("log do módulo do aviso", () => {
  it("nenhuma linha carrega texto, assunto nem nome", async () => {
    const t = montar();
    await t.entregar();
    t.estado.aviso.contatoId = null;
    t.estado.aviso.situacao = "pedido";
    t.estado.aviso.mensagemId = null;
    await t.entregar();
    t.estado.falhaNoMensageiro = true;
    await t.entregar({ ...mensagemDaFila, extra: 1 });
    const tudo = t.estado.linhas.join("\n");
    expect(tudo.length).toBeGreaterThan(0);
    for (const sonda of [TEXTO, ASSUNTO, "Fictício", "sintético"]) {
      expect(tudo).not.toContain(sonda);
    }
  });
});
