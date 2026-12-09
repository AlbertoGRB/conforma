import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usarDependencias } from "@/server/dependencias";
import { comParametros, criarFalsas, ORIGEM, type Falsas } from "@/server/testes/falsas";
import { usarDependenciasDaWhatsapp } from "@/server/whatsapp/dependencias";
import { criarFalsasDaWhatsapp, type FalsasDaWhatsapp } from "@/server/whatsapp/testes/falsas";
import { TETO_DE_RESPOSTAS_POR_DIA } from "@/server/whatsapp/webhook";
import { POST } from "./route";

const INSTANCIA = "conforma-aaaaaaaaaaaaaaaa";
const SEGREDO = "segredo-da-instancia-de-teste";
const ESCRITORIO = "11111111-1111-4111-8111-111111111111";

let falsas: Falsas;
let w: FalsasDaWhatsapp;
beforeEach(async () => {
  falsas = criarFalsas();
  w = criarFalsasDaWhatsapp();
  usarDependencias(falsas);
  usarDependenciasDaWhatsapp(w);
  await w.repositorio.prepararInstancia({
    escritorioId: ESCRITORIO,
    instancia: INSTANCIA,
    segredo: JSON.stringify({ token: "t", segredo: SEGREDO }),
    confirmouEm: new Date(),
  });
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDaWhatsapp(null);
});

function enviar(
  corpo: unknown,
  opcoes: { token?: string | null; instancia?: string; bruto?: string; ip?: string } = {},
) {
  const token = opcoes.token === undefined ? SEGREDO : opcoes.token;
  const instancia = opcoes.instancia ?? INSTANCIA;
  return POST(
    new Request(`${ORIGEM}/api/v1/webhooks/whatsapp/${instancia}`, {
      method: "POST",
      // Sem Origin e sem sessão: é a Evolution chamando.
      headers: {
        "content-type": "application/json",
        "x-real-ip": opcoes.ip ?? "10.0.0.1",
        ...(token ? { "x-conforma-token": token } : {}),
      },
      body: opcoes.bruto ?? JSON.stringify(corpo),
    }),
    comParametros({ instancia }),
  );
}

const abriu = (data = "2026-11-24T12:00:00.000Z") => ({
  event: "connection.update",
  instance: INSTANCIA,
  data: { instance: INSTANCIA, state: "open", statusReason: 200 },
  sender: "5511987651234@s.whatsapp.net",
  date_time: data,
});
const recebida = (id: string, de = "5521999998888", extra: Record<string, unknown> = {}) => ({
  event: "messages.upsert",
  instance: INSTANCIA,
  data: {
    key: { remoteJid: `${de}@s.whatsapp.net`, fromMe: false, id },
    pushName: "Fulano Ficticio",
    message: { conversation: "TEXTO-SECRETO-DA-MENSAGEM" },
    messageType: "conversation",
    ...extra,
  },
});
const status = (keyId: string, estado: string) => ({
  event: "messages.update",
  instance: INSTANCIA,
  data: { keyId, remoteJid: "5521999998888@s.whatsapp.net", fromMe: true, status: estado },
});

describe("POST /api/v1/webhooks/whatsapp/[instancia]", () => {
  describe("token", () => {
    it("token errado, ausente ou de outra instância: 401, sem mudar nada e sem enfileirar", async () => {
      for (const token of ["errado", null, "", SEGREDO + "x", SEGREDO.slice(1)]) {
        const resposta = await enviar(abriu(), { token });
        expect(resposta.status).toBe(401);
        expect((await resposta.json()).erro.codigo).toBe("SEM_SESSAO");
      }
      expect(w.estado.fila).toHaveLength(0);
    });

    it("instância que não existe responde 401 igual a token errado", async () => {
      const resposta = await enviar(abriu(), { instancia: "conforma-bbbbbbbbbbbbbbbb" });
      expect(resposta.status).toBe(401);
      expect(w.estado.fila).toHaveLength(0);
    });

    it("instância sem segredo (desconectada) não aceita nem o token antigo", async () => {
      await w.repositorio.limparInstancia(ESCRITORIO);
      expect((await enviar(abriu())).status).toBe(401);
    });

    it("nome de instância fora do padrão é 400 antes de qualquer consulta", async () => {
      expect((await enviar(abriu(), { instancia: "x" })).status).toBe(400);
    });

    it("não pede sessão nem Origin", async () => {
      expect(falsas.estado.usuario).toBeNull();
      expect((await enviar(abriu())).status).toBe(200);
    });
  });

  describe("tradução para a fila whatsapp_eventos", () => {
    it("conexão aberta vira estado conectado com o número só em dígitos", async () => {
      expect((await enviar(abriu())).status).toBe(200);
      expect(w.estado.fila).toEqual([
        {
          fila: "whatsapp_eventos",
          mensagem: {
            tipo: "conexao",
            instancia: INSTANCIA,
            estado: "conectado",
            numero: "5511987651234",
            idEvento: "conexao:open:2026-11-24T12:00:00.000Z",
          },
        },
      ]);
    });

    it("close e connecting viram desconectado e aguardando_qr", async () => {
      const base = { event: "connection.update", instance: INSTANCIA };
      await enviar({ ...base, data: { state: "close" }, date_time: "t1" });
      await enviar({ ...base, data: { state: "connecting" }, date_time: "t2" });
      expect(w.estado.fila.map((f) => f.mensagem["estado"])).toEqual([
        "desconectado",
        "aguardando_qr",
      ]);
    });

    it("o nome do evento vale em maiúsculas com sublinhado também", async () => {
      await enviar({ ...abriu("t3"), event: "CONNECTION_UPDATE" });
      expect(w.estado.fila).toHaveLength(1);
    });

    it("entregue e lida viram evento de entrega; enviada ao servidor e outros status são ignorados", async () => {
      await enviar(status("ABC1", "DELIVERY_ACK"));
      await enviar(status("ABC1", "READ"));
      await enviar(status("ABC1", "SERVER_ACK"));
      await enviar(status("ABC1", "PENDING"));
      expect(w.estado.fila.map((f) => f.mensagem)).toEqual([
        {
          tipo: "entrega",
          instancia: INSTANCIA,
          idMensagemExterno: "ABC1",
          situacao: "entregue",
          idEvento: "ABC1:entregue",
        },
        {
          tipo: "entrega",
          instancia: INSTANCIA,
          idMensagemExterno: "ABC1",
          situacao: "lida",
          idEvento: "ABC1:lida",
        },
      ]);
    });

    it("mensagem recebida vira só remetente e id: o texto e o nome nunca vão para a fila nem para o log", async () => {
      expect((await enviar(recebida("MSG1"))).status).toBe(200);
      expect(w.estado.fila).toEqual([
        {
          fila: "whatsapp_eventos",
          mensagem: {
            tipo: "recebida",
            instancia: INSTANCIA,
            de: "+5521999998888",
            idEvento: "MSG1",
          },
        },
      ]);
      const tudo = JSON.stringify(w.estado) + falsas.linhasDeLog.join("\n");
      expect(tudo).not.toContain("TEXTO-SECRETO-DA-MENSAGEM");
      expect(tudo).not.toContain("Fulano");
      expect(falsas.linhasDeLog.join("\n")).not.toContain("999998888");
    });

    it("mensagem nossa, de grupo, de status e de remetente estranho são ignoradas com 200", async () => {
      const casos = [
        recebida("A", "5521999998888", {
          key: { remoteJid: "5521999998888@s.whatsapp.net", fromMe: true, id: "A" },
        }),
        { ...recebida("B"), data: { key: { remoteJid: "120363@g.us", fromMe: false, id: "B" } } },
        {
          ...recebida("C"),
          data: { key: { remoteJid: "status@broadcast", fromMe: false, id: "C" } },
        },
        {
          ...recebida("D"),
          data: { key: { remoteJid: "abc@s.whatsapp.net", fromMe: false, id: "D" } },
        },
        { event: "contacts.update", instance: INSTANCIA, data: {} },
        { event: "messages.upsert", data: "lixo" },
      ];
      for (const caso of casos) expect((await enviar(caso)).status).toBe(200);
      expect(w.estado.fila).toHaveLength(0);
    });

    it("corpo que não é JSON é 400 (depois do token)", async () => {
      expect((await enviar(null, { bruto: "{não é json" })).status).toBe(400);
      expect((await enviar(null, { bruto: "{}", token: "errado" })).status).toBe(401);
    });
  });

  describe("repetição", () => {
    it("fila fora do ar: o evento dá erro e, quando a Evolution repete, entra na fila", async () => {
      w.estado.filaForaDoAr = true;
      expect((await enviar(recebida("MSG1"))).status).toBe(500);
      expect(w.estado.fila).toHaveLength(0);

      w.estado.filaForaDoAr = false;
      expect((await enviar(recebida("MSG1"))).status).toBe(200);
      expect(w.estado.fila).toHaveLength(1);
    });

    it("o mesmo evento com a fila de pé entra duas vezes: quem desfaz a repetição é o consumidor", async () => {
      expect((await enviar(recebida("MSG1"))).status).toBe(200);
      expect((await enviar(recebida("MSG1"))).status).toBe(200);
      expect(w.estado.fila).toHaveLength(2);
    });
  });

  describe("teto da resposta automática", () => {
    it("depois de 200 recebidas no dia, a instância para de enfileirar recebidas, mas continua com conexão e entrega", async () => {
      for (let i = 0; i < TETO_DE_RESPOSTAS_POR_DIA; i++) {
        expect((await enviar(recebida(`M${i}`, `55119${String(10000000 + i)}`))).status).toBe(200);
      }
      expect(w.estado.fila).toHaveLength(TETO_DE_RESPOSTAS_POR_DIA);

      expect((await enviar(recebida("MAIS", "5511911111111"))).status).toBe(200);
      expect(w.estado.fila).toHaveLength(TETO_DE_RESPOSTAS_POR_DIA);

      await enviar(abriu("depois-do-teto"));
      await enviar(status("Y1", "READ"));
      expect(w.estado.fila).toHaveLength(TETO_DE_RESPOSTAS_POR_DIA + 2);
    });
  });

  describe("limites", () => {
    it("corpo acima de 256 KB é 413, mesmo com o token certo", async () => {
      const grande = JSON.stringify({ event: "x", data: "a".repeat(260 * 1024) });
      const resposta = await enviar(null, { bruto: grande });
      expect(resposta.status).toBe(413);
      expect(w.estado.fila).toHaveLength(0);
    });

    it("a 601ª chamada do minuto de um IP recebe 429, com ou sem token certo", async () => {
      falsas.contadores.set("webhook_whatsapp:10.0.0.1", 600);
      expect((await enviar(abriu())).status).toBe(429);
      expect((await enviar(abriu(), { token: "errado" })).status).toBe(429);
      expect(w.estado.fila).toHaveLength(0);
    });

    it("o lixo de um IP não tira a cota da Evolution, que vem de outro IP", async () => {
      falsas.contadores.set("webhook_whatsapp:10.0.0.1", 600);
      expect((await enviar(abriu(), { token: "errado" })).status).toBe(429);
      expect((await enviar(abriu(), { ip: "10.0.0.2" })).status).toBe(200);
    });
  });

  it("o log da requisição não carrega o nome da instância nem o token", async () => {
    await enviar(abriu());
    await enviar(abriu(), { token: "errado" });
    const log = falsas.linhasDeLog.join("\n");
    expect(log).not.toContain(SEGREDO);
    expect(log).not.toContain("errado");
  });
});
