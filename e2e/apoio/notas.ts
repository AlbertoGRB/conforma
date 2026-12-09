import { createHmac, randomInt } from "node:crypto";
import {
  lerAmostra,
  renumerarNfe,
  renumerarNfse,
} from "../../packages/dominio/src/nota/amostras/ler-amostra.ts";
import {
  assinarNotaDeTeste,
  gerarCertificadoDeTeste,
  type CertificadoDeTeste,
} from "../../packages/dominio/src/nota/amostras/assinatura-de-teste.ts";
export { montarZip } from "../../apps/worker/src/entrada/testes/zip-falso.ts";

/** CNPJ do emitente das amostras sintéticas; cada teste troca por um CNPJ seu. */
const EMITENTE_DA_AMOSTRA = "11111111000111";

/** NF-e sintética com chave nova, emitida pelo CNPJ pedido. A assinatura da amostra deixa de valer. */
export function nfeDe(cnpj: string): string {
  const xml = renumerarNfe(lerAmostra("sinteticas", "nota-18300-correta.xml"), randomInt(1e5, 9e7));
  return xml.replaceAll(EMITENTE_DA_AMOSTRA, cnpj);
}

export function nfseDe(cnpj: string): string {
  const xml = renumerarNfse(
    lerAmostra("sinteticas", "nota-500-nfse-correta.xml"),
    randomInt(1e5, 9e7),
  );
  return xml.replaceAll(EMITENTE_DA_AMOSTRA, cnpj);
}

let certificado: CertificadoDeTeste | undefined;

/**
 * Assinatura digital de verdade, feita com um certificado de teste gerado na hora, nos algoritmos
 * que o leiaute da NF-e fixa (RSA-SHA1). Com SHA-256 o motor recusa o XML como fora do leiaute.
 */
export function assinarParaTeste(xml: string): string {
  certificado ??= gerarCertificadoDeTeste();
  return assinarNotaDeTeste(xml, certificado, true);
}

/** NF-e sintética com assinatura digital de verdade. */
export function nfeAssinadaDe(cnpj: string): string {
  return assinarParaTeste(nfeDe(cnpj));
}

/** O mesmo XML sem o bloco de assinatura digital. */
export function semAssinatura(xml: string): string {
  return xml.replace(/<(\w+:)?Signature[\s>][\s\S]*?<\/(\w+:)?Signature>/, "");
}

/** E-mail cru (MIME) com um anexo XML, como o Email Worker da Cloudflare o entregaria. */
export function emailComXml(e: {
  para: string;
  idMensagem: string;
  nomeDoAnexo: string;
  xml: string;
}) {
  const quebra = "\r\n";
  const anexo = Buffer.from(e.xml)
    .toString("base64")
    .replace(/(.{76})/g, `$1${quebra}`);
  return Buffer.from(
    [
      "From: Contabilidade do Cliente <financeiro@cliente.e2e.test>",
      `To: ${e.para}`,
      "Subject: Notas do mes",
      `Message-ID: <${e.idMensagem}>`,
      "MIME-Version: 1.0",
      'Content-Type: multipart/mixed; boundary="limite-e2e"',
      "",
      "--limite-e2e",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "Segue a nota do mes.",
      "--limite-e2e",
      `Content-Type: application/xml; name="${e.nomeDoAnexo}"`,
      `Content-Disposition: attachment; filename="${e.nomeDoAnexo}"`,
      "Content-Transfer-Encoding: base64",
      "",
      anexo,
      "--limite-e2e--",
      "",
    ].join(quebra),
  );
}

/** A mesma conta do Email Worker: HMAC-SHA256 de `<carimbo>.<destinatário>.<corpo>`. */
export function cabecalhosAssinados(e: { segredo: string; para: string; corpo: Buffer }) {
  const carimbo = String(Math.floor(Date.now() / 1000));
  const assinatura = createHmac("sha256", e.segredo)
    .update(`${carimbo}.${e.para}.`)
    .update(e.corpo)
    .digest("hex");
  return {
    "content-type": "message/rfc822",
    "x-conforma-assinatura": `sha256=${assinatura}`,
    "x-conforma-carimbo": carimbo,
    "x-conforma-para": e.para,
  };
}
