import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { assinarEmail } from "@/adapters/caixa-entrada/cloudflare";
import { CABECALHO_DESTINATARIO_EMAIL } from "@/adapters/caixa-entrada/porta";
import { usarDependencias } from "@/server/dependencias";
import { usarDependenciasDaEntrada } from "@/server/entrada/dependencias";
import {
  criarFalsasDaEntrada,
  DOMINIO_DO_EMAIL,
  SEGREDO_DO_EMAIL,
  type FalsasDaEntrada,
} from "@/server/entrada/testes/falsas";
import {
  comParametros,
  criarFalsas,
  ESCRITORIO_A,
  ESCRITORIO_B,
  type Falsas,
} from "@/server/testes/falsas";
import { CABECALHO_ASSINATURA_EMAIL, CABECALHO_CARIMBO_EMAIL } from "@/shared/contratos/v1-entrada";
import { POST } from "./route";

let base: Falsas;
let entrada: FalsasDaEntrada;

const APELIDO = "aurora-3f9a";
const PARA = `${APELIDO}@notas.${DOMINIO_DO_EMAIL}`;
const CARIMBO = String(Math.floor(Date.parse("2026-11-24T12:00:00.000Z") / 1000));
const xml = '<?xml version="1.0"?><nota><valor>10.00</valor></nota>';

beforeEach(() => {
  base = criarFalsas();
  entrada = criarFalsasDaEntrada(base);
  usarDependencias(base);
  usarDependenciasDaEntrada(entrada);
  entrada.dados.configs.set(ESCRITORIO_A, {
    apelido: APELIDO,
    emailLigado: true,
    retencaoDias: 30,
    diaPedido: 5,
    pedidoLigado: false,
  });
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDaEntrada(null);
});

function emailCru(opcoes: { messageId?: string; anexos?: [string, string][] } = {}): Uint8Array {
  const limite = "limite-de-teste";
  const partes = (opcoes.anexos ?? [["nota.xml", xml]]).map(
    ([nome, conteudo]) =>
      `--${limite}\r\nContent-Type: application/octet-stream; name="${nome}"\r\n` +
      `Content-Disposition: attachment; filename="${nome}"\r\nContent-Transfer-Encoding: base64\r\n\r\n` +
      `${Buffer.from(conteudo).toString("base64")}\r\n`,
  );
  const texto =
    `From: Fulano <fulano@erp.exemplo.test>\r\nTo: ${PARA}\r\nSubject: notas\r\n` +
    `Message-ID: <${opcoes.messageId ?? "m1@erp.exemplo.test"}>\r\n` +
    `Content-Type: multipart/mixed; boundary="${limite}"\r\n\r\n` +
    `--${limite}\r\nContent-Type: text/plain\r\n\r\nCorpo que não pode ser guardado\r\n` +
    `${partes.join("")}--${limite}--\r\n`;
  return new TextEncoder().encode(texto);
}

function enviar(
  corpo: Uint8Array,
  ajustes: { carimbo?: string; assinatura?: string; para?: string; segredo?: string } = {},
) {
  const carimbo = ajustes.carimbo ?? CARIMBO;
  const para = ajustes.para ?? PARA;
  const assinatura =
    ajustes.assinatura ??
    `sha256=${assinarEmail(ajustes.segredo ?? SEGREDO_DO_EMAIL, carimbo, para, corpo)}`;
  return POST(
    new Request("http://localhost:3000/api/v1/webhooks/email", {
      method: "POST",
      headers: {
        [CABECALHO_ASSINATURA_EMAIL]: assinatura,
        [CABECALHO_CARIMBO_EMAIL]: carimbo,
        [CABECALHO_DESTINATARIO_EMAIL]: para,
        "content-type": "message/rfc822",
        "x-real-ip": "203.0.113.9",
      },
      body: corpo as unknown as BodyInit,
    }),
    comParametros({}),
  );
}

describe("POST /api/v1/webhooks/email", () => {
  it("e-mail assinado cria o lote de origem email e põe na fila, sem guardar o corpo", async () => {
    const resposta = await enviar(emailCru());
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados).toEqual({ recebido: true });

    expect(entrada.dados.lotesRecebidos).toHaveLength(1);
    expect(entrada.dados.lotesRecebidos[0]).toMatchObject({
      escritorioId: ESCRITORIO_A,
      origem: "email",
      linkEnvioId: null,
      remetenteMascarado: "f***@erp.exemplo.test",
    });
    expect(entrada.dados.filaDeLotes).toHaveLength(1);
    const guardados = [...entrada.armazenados.entries()];
    expect(guardados).toHaveLength(1);
    expect(guardados[0]![0]).toContain(`${ESCRITORIO_A}/`);
    expect(new TextDecoder().decode(guardados[0]![1].bytes)).toBe(xml);
  });

  it("o mesmo Message-ID de novo responde 2xx e não cria outro lote", async () => {
    await enviar(emailCru({ messageId: "repetido@erp.exemplo.test" }));
    const segunda = await enviar(emailCru({ messageId: "repetido@erp.exemplo.test" }));
    expect(segunda.status).toBe(200);
    expect((await segunda.json()).dados).toEqual({ recebido: false });
    expect(entrada.dados.lotesRecebidos).toHaveLength(1);
    expect(entrada.dados.filaDeLotes).toHaveLength(1);
    expect(entrada.armazenados.size).toBe(1);
  });

  it.each(["suspensa", "cancelada"] as const)(
    "conta %s responde 200 com recebido false e não grava nada",
    async (situacao) => {
      base.plano.situacao = situacao;
      const resposta = await enviar(emailCru());
      expect(resposta.status).toBe(200);
      expect((await resposta.json()).dados).toEqual({ recebido: false });
      expect(entrada.armazenados.size).toBe(0);
      expect(entrada.dados.lotesRecebidos).toHaveLength(0);
      expect(entrada.dados.filaDeLotes).toHaveLength(0);
    },
  );

  it("o e-mail tem cota própria: o upload da equipe não a gasta, e o e-mail não gasta a do upload", async () => {
    base.contadores.set(`lote:${ESCRITORIO_A}`, 30);
    expect((await enviar(emailCru())).status).toBe(200);
    expect(entrada.dados.lotesRecebidos).toHaveLength(1);

    base.contadores.set(`lote_email:${ESCRITORIO_A}`, 60);
    const estourou = await enviar(emailCru({ messageId: "outro@erp.exemplo.test" }));
    expect(estourou.status).toBe(429);
    expect(base.contadores.get(`lote:${ESCRITORIO_A}`)).toBe(30);
  });

  it("assinatura errada responde 403 e não grava nada", async () => {
    const resposta = await enviar(emailCru(), { segredo: "outro-segredo" });
    expect(resposta.status).toBe(403);
    expect(entrada.dados.lotesRecebidos).toHaveLength(0);
    expect(entrada.armazenados.size).toBe(0);
  });

  it("assinatura com formato torto responde 403", async () => {
    expect((await enviar(emailCru(), { assinatura: "abc" })).status).toBe(403);
  });

  it("carimbo velho, mesmo bem assinado, responde 403", async () => {
    const velho = String(Number(CARIMBO) - 6 * 60);
    expect((await enviar(emailCru(), { carimbo: velho })).status).toBe(403);
  });

  it("o corpo alterado depois de assinado derruba a assinatura", async () => {
    const original = emailCru();
    const assinatura = `sha256=${assinarEmail(SEGREDO_DO_EMAIL, CARIMBO, PARA, original)}`;
    expect(
      (await enviar(emailCru({ messageId: "outro@erp.exemplo.test" }), { assinatura })).status,
    ).toBe(403);
  });

  it("endereço que não existe responde 2xx sem criar lote", async () => {
    const resposta = await enviar(emailCru(), {
      para: `inexistente-0000@notas.${DOMINIO_DO_EMAIL}`,
    });
    expect(resposta.status).toBe(200);
    expect(entrada.dados.lotesRecebidos).toHaveLength(0);
  });

  it("entrada desligada responde 2xx sem criar lote", async () => {
    entrada.dados.configs.get(ESCRITORIO_A)!.emailLigado = false;
    expect((await enviar(emailCru())).status).toBe(200);
    expect(entrada.dados.lotesRecebidos).toHaveLength(0);
  });

  it("e-mail sem anexo .xml ou .zip responde 2xx sem criar lote", async () => {
    const resposta = await enviar(
      emailCru({
        anexos: [
          ["foto.png", "x"],
          ["contrato.pdf", "%PDF"],
        ],
      }),
    );
    expect(resposta.status).toBe(200);
    expect(entrada.dados.lotesRecebidos).toHaveLength(0);
  });

  it("lê só o .xml e o .zip entre vários anexos", async () => {
    await enviar(
      emailCru({
        anexos: [
          ["a.xml", xml],
          ["b.ZIP", "PK-falso"],
          ["c.png", "x"],
        ],
      }),
    );
    expect(entrada.armazenados.size).toBe(2);
  });

  it("o escritório é o do apelido: outro escritório não recebe", async () => {
    entrada.dados.configs.set(ESCRITORIO_B, {
      apelido: "outro-1111",
      emailLigado: true,
      retencaoDias: 30,
      diaPedido: 5,
      pedidoLigado: false,
    });
    await enviar(emailCru());
    expect(entrada.dados.lotesRecebidos.map((l) => l.escritorioId)).toEqual([ESCRITORIO_A]);
  });

  it("não deixa e-mail, nome de arquivo nem XML nos logs", async () => {
    await enviar(emailCru());
    const logs = base.linhasDeLog.join("\n");
    expect(logs).not.toContain("fulano@");
    expect(logs).not.toContain("<valor>");
  });
});
