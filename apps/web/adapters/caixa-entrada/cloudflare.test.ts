import { describe, expect, it } from "vitest";
import { CABECALHO_ASSINATURA_EMAIL, CABECALHO_CARIMBO_EMAIL } from "@/shared/contratos/v1-entrada";
import { assinarEmail, criarCaixaCloudflare, mascararRemetente } from "./cloudflare";
import { CABECALHO_DESTINATARIO_EMAIL, ErroPermanenteDoEmail } from "./porta";

const SEGREDO = "segredo-so-de-teste";
const AGORA = new Date("2026-11-24T12:00:00.000Z");
const CARIMBO = String(Math.floor(AGORA.getTime() / 1000));
const PARA = "aurora-3f9a@notas.exemplo.test";

const xmlSintetico = '<?xml version="1.0"?><nota><valor>10.00</valor></nota>';

function emailCru(
  opcoes: { messageId?: string | null; anexos?: [string, string][] } = {},
): Uint8Array {
  const limite = "limite-de-teste";
  const partes = (opcoes.anexos ?? [["nota.xml", xmlSintetico]]).map(
    ([nome, conteudo]) =>
      `--${limite}\r\nContent-Type: application/octet-stream; name="${nome}"\r\n` +
      `Content-Disposition: attachment; filename="${nome}"\r\nContent-Transfer-Encoding: base64\r\n\r\n` +
      `${Buffer.from(conteudo).toString("base64")}\r\n`,
  );
  const id =
    opcoes.messageId === null
      ? ""
      : `Message-ID: <${opcoes.messageId ?? "abc@erp.exemplo.test"}>\r\n`;
  const texto =
    `From: Fulano <fulano@erp.exemplo.test>\r\nTo: ${PARA}\r\nSubject: notas\r\n${id}` +
    `Content-Type: multipart/mixed; boundary="${limite}"\r\n\r\n` +
    `--${limite}\r\nContent-Type: text/plain\r\n\r\nCorpo com dado que não pode ser guardado\r\n` +
    `${partes.join("")}--${limite}--\r\n`;
  return new TextEncoder().encode(texto);
}

function requisicao(
  corpo: Uint8Array,
  ajustes: { carimbo?: string; assinatura?: string; para?: string | null; segredo?: string } = {},
): Request {
  const carimbo = ajustes.carimbo ?? CARIMBO;
  const para = ajustes.para === undefined ? PARA : ajustes.para;
  const assinatura =
    ajustes.assinatura ??
    `sha256=${assinarEmail(ajustes.segredo ?? SEGREDO, carimbo, para ?? "", corpo)}`;
  const cabecalhos: Record<string, string> = {
    [CABECALHO_ASSINATURA_EMAIL]: assinatura,
    [CABECALHO_CARIMBO_EMAIL]: carimbo,
  };
  if (para) cabecalhos[CABECALHO_DESTINATARIO_EMAIL] = para;
  return new Request("http://localhost:3000/api/v1/webhooks/email", {
    method: "POST",
    headers: cabecalhos,
    body: corpo as unknown as BodyInit,
  });
}

const caixa = criarCaixaCloudflare({ segredo: () => SEGREDO, agora: () => AGORA });

describe("caixa de entrada da Cloudflare", () => {
  it("abre o e-mail assinado e devolve só os anexos .xml e .zip", async () => {
    const corpo = emailCru({
      anexos: [
        ["nota.xml", xmlSintetico],
        ["lote.ZIP", "PK-falso"],
        ["foto.png", "nao-e-nota"],
        ["contrato.pdf", "%PDF"],
      ],
    });
    const recebido = await caixa.validar(requisicao(corpo));
    expect(recebido?.anexos.map((a) => a.nome)).toEqual(["nota.xml", "lote.ZIP"]);
    expect(recebido?.anexos.map((a) => a.tipo)).toEqual(["application/xml", "application/zip"]);
    expect(new TextDecoder().decode(recebido?.anexos[0]?.conteudo)).toBe(xmlSintetico);
  });

  it("descarta o corpo do e-mail e mascara o remetente", async () => {
    const recebido = await caixa.validar(requisicao(emailCru()));
    expect(JSON.stringify(recebido)).not.toContain("Corpo com dado");
    expect(recebido?.remetenteMascarado).toBe("f***@erp.exemplo.test");
    expect(JSON.stringify(recebido)).not.toContain("fulano");
  });

  it("usa o Message-ID sem os sinais e o destinatário do envelope", async () => {
    const recebido = await caixa.validar(
      requisicao(emailCru({ messageId: "abc@erp.exemplo.test" })),
    );
    expect(recebido?.idMensagem).toBe("abc@erp.exemplo.test");
    expect(recebido?.para).toBe(PARA);
  });

  it("sem Message-ID, o mesmo e-mail repetido tem o mesmo identificador", async () => {
    const corpo = emailCru({ messageId: null });
    const a = await caixa.validar(requisicao(corpo));
    const b = await caixa.validar(requisicao(corpo));
    expect(a?.idMensagem).toMatch(/^sem-id:[0-9a-f]{64}$/);
    expect(b?.idMensagem).toBe(a?.idMensagem);
  });

  it("recusa HMAC errado, segredo errado e corpo adulterado", async () => {
    const corpo = emailCru();
    expect(
      await caixa.validar(requisicao(corpo, { assinatura: `sha256=${"0".repeat(64)}` })),
    ).toBeNull();
    expect(await caixa.validar(requisicao(corpo, { segredo: "outro-segredo" }))).toBeNull();
    const adulterado = requisicao(corpo);
    const outro = emailCru({ messageId: "outro@erp.exemplo.test" });
    expect(
      await caixa.validar(
        new Request(adulterado.url, {
          method: "POST",
          headers: adulterado.headers,
          body: outro as unknown as BodyInit,
        }),
      ),
    ).toBeNull();
  });

  it("recusa assinatura sem o prefixo, em maiúsculas ou de outro tamanho", async () => {
    const corpo = emailCru();
    const boa = assinarEmail(SEGREDO, CARIMBO, PARA, corpo);
    expect(await caixa.validar(requisicao(corpo, { assinatura: boa }))).toBeNull();
    expect(
      await caixa.validar(requisicao(corpo, { assinatura: `sha256=${boa.toUpperCase()}` })),
    ).toBeNull();
    expect(
      await caixa.validar(requisicao(corpo, { assinatura: `sha256=${boa.slice(2)}` })),
    ).toBeNull();
  });

  it("recusa carimbo fora de 5 minutos, para o passado e para o futuro", async () => {
    const corpo = emailCru();
    const segundos = Number(CARIMBO);
    expect(await caixa.validar(requisicao(corpo, { carimbo: String(segundos - 301) }))).toBeNull();
    expect(await caixa.validar(requisicao(corpo, { carimbo: String(segundos + 301) }))).toBeNull();
    expect(
      await caixa.validar(requisicao(corpo, { carimbo: String(segundos - 299) })),
    ).not.toBeNull();
    expect(await caixa.validar(requisicao(corpo, { carimbo: "ontem" }))).toBeNull();
  });

  it("recusa quando falta o destinatário, porque ele entra na assinatura", async () => {
    expect(await caixa.validar(requisicao(emailCru(), { para: null }))).toBeNull();
    const corpo = emailCru();
    const trocado = requisicao(corpo);
    trocado.headers.set(CABECALHO_DESTINATARIO_EMAIL, "outro-1234@notas.exemplo.test");
    expect(await caixa.validar(trocado)).toBeNull();
  });

  it("e-mail autêntico mas ilegível vira erro permanente, não recusa", async () => {
    const partes = Array.from(
      { length: 300 },
      (_, i) => `--l\r\nContent-Type: text/plain\r\n\r\nparte ${i}\r\n`,
    ).join("");
    const corpo = new TextEncoder().encode(
      `From: a@b.test\r\nContent-Type: multipart/mixed; boundary="l"\r\n\r\n${partes}--l--\r\n`,
    );
    await expect(caixa.validar(requisicao(corpo))).rejects.toBeInstanceOf(ErroPermanenteDoEmail);
  });
});

describe("mascararRemetente", () => {
  it.each([
    ["Fulano@Empresa.com.br", "F***@empresa.com.br"],
    ["a@b.test", "a***@b.test"],
    ["sem-arroba", "***"],
    ["", "***"],
    [undefined, "***"],
  ])("%s vira %s", (entrada, saida) => {
    expect(mascararRemetente(entrada)).toBe(saida);
  });
});
