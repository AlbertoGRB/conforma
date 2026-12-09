import type { EventoWhatsapp } from "@conforma/dominio/mensagem";
import { describe, expect, it } from "vitest";
import { DONO, ESCRITORIO } from "./testes/falsos.ts";
import { montarModuloDeTeste } from "./testes/modulo.ts";

const INSTANCIA = "conforma-aaaa";
let sequencia = 0;
const idEvento = () => `evento-${++sequencia}`;

function preparar() {
  const t = montarModuloDeTeste();
  t.ligarNumero();
  t.estado.emailsDosMembros.set(DONO, "dono.sintetico@exemplo.test");
  const tratar = async (evento: EventoWhatsapp) => {
    await t.fila.enviar("whatsapp_eventos", evento);
    await t.processar("whatsapp_eventos");
  };
  const alertas = () => t.estado.mensagens.filter((m) => m.tipo === "alerta" && m.erro !== "x");
  return { t, tratar, alertas };
}

const queda = (): EventoWhatsapp => ({
  tipo: "conexao",
  instancia: INSTANCIA,
  estado: "desconectado",
  idEvento: idEvento(),
});
const conectou = (numero?: string): EventoWhatsapp => ({
  tipo: "conexao",
  instancia: INSTANCIA,
  estado: "conectado",
  ...(numero ? { numero } : {}),
  idEvento: idEvento(),
});

describe("evento de conexão", () => {
  it("conectado grava a situação e só a máscara do número", async () => {
    const { t, tratar } = preparar();
    t.estado.numeros.get(ESCRITORIO)!.situacao = "aguardando_qr";
    await tratar(conectou("5511987651234"));
    expect(t.estado.numeros.get(ESCRITORIO)).toMatchObject({
      situacao: "conectado",
      numeroMascarado: "+55 11 9••••-1234",
      caiuEm: null,
    });
    expect(JSON.stringify([...t.estado.numeros.values()])).not.toContain("987651234");
  });

  it("queda marca o número, e o dono recebe o alerta por e-mail", async () => {
    const { t, tratar, alertas } = preparar();
    await tratar(queda());
    expect(t.estado.numeros.get(ESCRITORIO)).toMatchObject({
      situacao: "caiu",
      caiuEm: t.relogio.agora,
      alertadoEm: t.relogio.agora,
    });
    expect(alertas()).toHaveLength(1);
    expect(alertas()[0]).toMatchObject({
      membroUsuarioId: DONO,
      canal: "email",
      assunto: "WhatsApp de avisos desconectado",
    });
    await t.esgotar();
    expect(t.email.enviados).toHaveLength(1);
    expect(t.email.enviados[0]?.para).toBe("dono.sintetico@exemplo.test");
  });

  it("o alerta sai uma vez só em 6 h, mesmo com várias quedas", async () => {
    const { t, tratar, alertas } = preparar();
    await tratar(queda());
    await tratar(conectou());
    t.relogio.avancar(3600);
    await tratar(queda());
    expect(alertas()).toHaveLength(1);

    await tratar(conectou());
    t.relogio.avancar(6 * 3600);
    await tratar(queda());
    expect(alertas()).toHaveLength(2);
  });

  it("fechar a conexão enquanto o QR é lido, ou depois de desconectar de propósito, não é queda", async () => {
    const { t, tratar, alertas } = preparar();
    t.estado.numeros.get(ESCRITORIO)!.situacao = "aguardando_qr";
    await tratar(queda());
    t.estado.numeros.get(ESCRITORIO)!.situacao = "desconectado";
    await tratar(queda());
    expect(t.estado.numeros.get(ESCRITORIO)?.situacao).toBe("desconectado");
    expect(alertas()).toHaveLength(0);
  });

  it("instância desconhecida é ignorada", async () => {
    const { t, tratar, alertas } = preparar();
    await tratar({ ...queda(), instancia: "conforma-zzzz" });
    expect(t.estado.numeros.get(ESCRITORIO)?.situacao).toBe("conectado");
    expect(alertas()).toHaveLength(0);
  });
});

describe("o mesmo evento duas vezes (a Evolution repete e o webhook não deduplica)", () => {
  it("conexão: a queda repetida não marca nem alerta de novo", async () => {
    const { t, alertas } = preparar();
    const evento = queda();
    await t.fila.enviar("whatsapp_eventos", evento);
    await t.fila.enviar("whatsapp_eventos", evento);
    await t.processar("whatsapp_eventos");
    await t.processar("whatsapp_eventos");
    expect(t.estado.numeros.get(ESCRITORIO)?.situacao).toBe("caiu");
    expect(alertas()).toHaveLength(1);
  });

  it("conexão: conectado repetido deixa o número como estava", async () => {
    const { t, tratar } = preparar();
    t.estado.numeros.get(ESCRITORIO)!.situacao = "aguardando_qr";
    const evento = conectou("5511987651234");
    await tratar(evento);
    await tratar(evento);
    expect(t.estado.numeros.get(ESCRITORIO)).toMatchObject({
      situacao: "conectado",
      numeroMascarado: "+55 11 9••••-1234",
    });
  });

  it("entrega: o mesmo status duas vezes não muda mais nada", async () => {
    const { t, tratar } = preparar();
    const contato = t.novoContato();
    const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }));
    await t.esgotar();
    const evento: EventoWhatsapp = {
      tipo: "entrega",
      instancia: INSTANCIA,
      idMensagemExterno: "ext-1",
      situacao: "entregue",
      idEvento: idEvento(),
    };
    await tratar(evento);
    await tratar(evento);
    expect((await t.repo.obter(mensagemId))?.situacao).toBe("entregue");
  });

  it("recebida: a resposta automática sai uma vez só", async () => {
    const { t, tratar } = preparar();
    const evento: EventoWhatsapp = {
      tipo: "recebida",
      instancia: INSTANCIA,
      de: "+5511955554444",
      idEvento: idEvento(),
    };
    await tratar(evento);
    await tratar(evento);
    await t.esgotar();
    expect(t.whatsapp.enviados).toHaveLength(1);
  });
});

describe("evento de entrega", () => {
  async function enviada() {
    const p = preparar();
    const contato = p.t.novoContato();
    const { mensagemId } = await p.t.mensageiro.enfileirar(p.t.aviso({ contatoId: contato }));
    await p.t.esgotar();
    return { ...p, mensagemId };
  }
  const entrega = (situacao: "entregue" | "lida") => ({
    tipo: "entrega" as const,
    instancia: INSTANCIA,
    idMensagemExterno: "ext-1",
    situacao,
    idEvento: idEvento(),
  });

  it("entregue e depois lida", async () => {
    const { t, tratar, mensagemId } = await enviada();
    await tratar(entrega("entregue"));
    expect((await t.repo.obter(mensagemId))?.situacao).toBe("entregue");
    await tratar(entrega("lida"));
    expect((await t.repo.obter(mensagemId))?.situacao).toBe("lida");
  });

  it("evento atrasado não rebaixa a situação", async () => {
    const { t, tratar, mensagemId } = await enviada();
    await tratar(entrega("lida"));
    await tratar(entrega("entregue"));
    expect((await t.repo.obter(mensagemId))?.situacao).toBe("lida");
  });

  it("id que não é nosso é ignorado", async () => {
    const { t, tratar, mensagemId } = await enviada();
    await tratar({ ...entrega("lida"), idMensagemExterno: "de-outra-conversa" });
    expect((await t.repo.obter(mensagemId))?.situacao).toBe("enviada");
  });
});

describe("evento de mensagem recebida", () => {
  const recebida = (de = "+5511955554444"): EventoWhatsapp => ({
    tipo: "recebida",
    instancia: INSTANCIA,
    de,
    idEvento: idEvento(),
  });

  it("responde com o texto do escritório e o canal de atendimento", async () => {
    const { t, tratar } = preparar();
    await tratar(recebida());
    await t.esgotar();
    expect(t.whatsapp.enviados).toEqual([
      {
        instancia: INSTANCIA,
        telefone: "+5511955554444",
        texto: "Este número só envia avisos.\n(11) 3000-0000",
      },
    ]);
  });

  it("só uma resposta por pessoa a cada 24 h", async () => {
    const { t, tratar } = preparar();
    await tratar(recebida());
    await tratar(recebida());
    await tratar(recebida());
    await t.esgotar();
    expect(t.whatsapp.enviados).toHaveLength(1);
    expect(t.estado.mensagens).toHaveLength(1);

    t.relogio.avancar(25 * 3600);
    await tratar(recebida());
    await t.esgotar();
    expect(t.whatsapp.enviados).toHaveLength(2);
  });

  it("pessoas diferentes recebem, cada uma, a sua", async () => {
    const { t, tratar } = preparar();
    await tratar(recebida("+5511955554444"));
    await tratar(recebida("+5511966665555"));
    await t.esgotar();
    expect(t.whatsapp.enviados).toHaveLength(2);
  });

  it("guarda só o registro da resposta, com o número mascarado, e nada do que a pessoa escreveu", async () => {
    const { t, tratar } = preparar();
    await tratar(recebida());
    const [registro] = t.estado.mensagens;
    expect(registro).toMatchObject({
      tipo: "alerta",
      destinoMascarado: "+55 11 9••••-4444",
      chaveDeduplicacao: "resposta-automatica",
    });
    expect(JSON.stringify(t.estado.mensagens)).not.toContain("955554444");
  });

  it("com o número fora do ar não responde", async () => {
    const { t, tratar } = preparar();
    t.estado.numeros.get(ESCRITORIO)!.situacao = "caiu";
    await tratar(recebida());
    expect(t.estado.mensagens).toHaveLength(0);
  });
});

describe("formato da fila", () => {
  it("evento com campo a mais ou tipo desconhecido vai para o arquivo", async () => {
    const { t } = preparar();
    const consumidor = t.consumidor("whatsapp_eventos");
    const ctx = { idMensagem: 1, tentativas: 1, log: t.log };
    expect(await consumidor.processarBruto({ ...queda(), texto: "oi" }, ctx)).toBe("invalida");
    expect(
      await consumidor.processarBruto({ tipo: "outro", instancia: "x", idEvento: "1" }, ctx),
    ).toBe("invalida");
    expect(
      await consumidor.processarBruto(
        { tipo: "recebida", instancia: "x", de: "11 98765-1234", idEvento: "1" },
        ctx,
      ),
    ).toBe("invalida");
  });
});
