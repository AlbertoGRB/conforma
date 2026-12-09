import { describe, expect, it } from "vitest";
import { ErroEvolution } from "../../../web/adapters/evolution/cliente.ts";
import { DONO, ESCRITORIO } from "./testes/falsos.ts";
import { montarModuloDeTeste } from "./testes/modulo.ts";

function preparar(situacao: "conectado" | "aguardando_qr" | "caiu" = "conectado") {
  const t = montarModuloDeTeste();
  t.ligarNumero({ situacao });
  t.estado.emailsDosMembros.set(DONO, "dono.sintetico@exemplo.test");
  const rotinas = t.modulo.rotinas;
  const ctx = { idMensagem: 1, tentativas: 1, log: t.log };
  return {
    t,
    conferir: () => rotinas["conferir_whatsapp"]!(ctx),
    apagar: () => rotinas["apagar_texto_mensagem"]!(ctx),
    limparArquivo: () => rotinas["limpar_arquivo_das_filas"]!(ctx),
  };
}

describe("rotina conferir_whatsapp", () => {
  it("as rotinas estão registradas", () => {
    const { t } = preparar();
    expect(Object.keys(t.modulo.rotinas).sort()).toEqual([
      "apagar_texto_mensagem",
      "conferir_whatsapp",
      "limpar_arquivo_das_filas",
    ]);
  });

  it("número conectado que a Evolution diz estar fora do ar vira queda, com alerta", async () => {
    const { t, conferir } = preparar();
    t.whatsapp.estado.situacao = "desconectado";
    await conferir();
    expect(t.estado.numeros.get(ESCRITORIO)?.situacao).toBe("caiu");
    expect(t.estado.mensagens.filter((m) => m.tipo === "alerta")).toHaveLength(1);
  });

  it("conferir de 5 em 5 minutos não repete o alerta antes de 6 h, e repete depois", async () => {
    const { t, conferir } = preparar();
    t.whatsapp.estado.situacao = "desconectado";
    await conferir();
    for (let i = 0; i < 10; i++) {
      t.relogio.avancar(300);
      await conferir();
    }
    expect(t.estado.mensagens.filter((m) => m.tipo === "alerta")).toHaveLength(1);
    t.relogio.avancar(6 * 3600);
    await conferir();
    expect(t.estado.mensagens.filter((m) => m.tipo === "alerta")).toHaveLength(2);
  });

  it("número caído que voltou a conectar (webhook perdido) volta a conectado", async () => {
    const { t, conferir } = preparar("caiu");
    t.estado.numeros.get(ESCRITORIO)!.caiuEm = new Date("2026-11-25T10:00:00Z");
    await conferir();
    expect(t.estado.numeros.get(ESCRITORIO)).toMatchObject({ situacao: "conectado", caiuEm: null });
  });

  it("QR lido sem o webhook chegar vira conectado", async () => {
    const { t, conferir } = preparar("aguardando_qr");
    await conferir();
    expect(t.estado.numeros.get(ESCRITORIO)?.situacao).toBe("conectado");
  });

  it("QR que ninguém leu em 30 minutos volta para desconectado", async () => {
    const { t, conferir } = preparar("aguardando_qr");
    t.estado.numeros.get(ESCRITORIO)!.atualizadoEm = t.relogio.agora;
    t.whatsapp.estado.situacao = "aguardando_qr";
    await conferir();
    expect(t.estado.numeros.get(ESCRITORIO)?.situacao).toBe("aguardando_qr");
    t.relogio.avancar(31 * 60);
    await conferir();
    expect(t.estado.numeros.get(ESCRITORIO)?.situacao).toBe("desconectado");
  });

  it("Evolution fora do ar não derruba o número nem alerta", async () => {
    const { t, conferir } = preparar();
    t.whatsapp.estado.falhaNaSituacao = new ErroEvolution("indisponivel");
    await conferir();
    expect(t.estado.numeros.get(ESCRITORIO)?.situacao).toBe("conectado");
    expect(t.estado.mensagens).toHaveLength(0);
  });
});

describe("rotina apagar_texto_mensagem", () => {
  it("manda o banco limpar o arquivo das filas com mais de 30 dias", async () => {
    const { t, limparArquivo } = preparar();
    await limparArquivo();
    expect(t.estado.limpezasDoArquivo).toEqual([30]);
  });

  it("manda o banco apagar o texto com mais de 90 dias", async () => {
    const { t, apagar } = preparar();
    await apagar();
    expect(t.estado.textosApagados).toBe(1);
  });
});
