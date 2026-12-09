import { generateKeyPairSync, createSign, X509Certificate } from "node:crypto";
import { SignedXml } from "xml-crypto";

export type CertificadoDeTeste = {
  chavePrivada: string;
  certificadoPem: string;
  certificadoBase64: string;
};

function der(tag: number, ...partes: Buffer[]): Buffer {
  const corpo = Buffer.concat(partes);
  const tamanho =
    corpo.length < 128
      ? Buffer.from([corpo.length])
      : corpo.length < 256
        ? Buffer.from([0x81, corpo.length])
        : Buffer.from([0x82, corpo.length >> 8, corpo.length & 0xff]);
  return Buffer.concat([Buffer.from([tag]), tamanho, corpo]);
}

const SEQUENCIA = 0x30;
const algoritmo = der(
  SEQUENCIA,
  der(0x06, Buffer.from("2a864886f70d01010b", "hex")),
  Buffer.from([0x05, 0x00]),
);

function nome(cn: string): Buffer {
  const atributo = der(
    SEQUENCIA,
    der(0x06, Buffer.from("550403", "hex")),
    der(0x0c, Buffer.from(cn)),
  );
  return der(SEQUENCIA, der(0x31, atributo));
}

/** O Node não emite certificado; este monta um X.509 autoassinado mínimo, só para os testes. */
export function gerarCertificadoDeTeste(cn = "Certificado de Teste"): CertificadoDeTeste {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const validade = der(
    SEQUENCIA,
    der(0x17, Buffer.from("250101000000Z")),
    der(0x17, Buffer.from("490101000000Z")),
  );
  const corpo = der(
    SEQUENCIA,
    der(0xa0, der(0x02, Buffer.from([2]))),
    der(0x02, Buffer.from([1])),
    algoritmo,
    nome(cn),
    validade,
    nome(cn),
    publicKey.export({ type: "spki", format: "der" }),
  );
  const assinatura = createSign("sha256").update(corpo).sign(privateKey);
  const certificado = der(
    SEQUENCIA,
    corpo,
    algoritmo,
    der(0x03, Buffer.concat([Buffer.from([0]), assinatura])),
  );
  const certificadoBase64 = certificado.toString("base64");
  const certificadoPem = `-----BEGIN CERTIFICATE-----\n${certificadoBase64.match(/.{1,64}/g)!.join("\n")}\n-----END CERTIFICATE-----\n`;
  new X509Certificate(certificadoPem);
  return {
    chavePrivada: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    certificadoPem,
    certificadoBase64,
  };
}

const ASSINATURA_FALSA = /<ds:Signature[\s\S]*?<\/ds:Signature>/;

/** Troca a assinatura de enfeite das amostras da prova por uma assinatura de verdade, irmã do infNFe/infNFSe. */
export function assinarNotaDeTeste(
  xml: string,
  certificado: CertificadoDeTeste,
  sha1 = false,
): string {
  const semAssinatura = xml.replace(ASSINATURA_FALSA, "");
  const elemento = semAssinatura.includes("<infNFSe") ? "infNFSe" : "infNFe";
  const assinador = new SignedXml({
    privateKey: certificado.chavePrivada,
    publicCert: certificado.certificadoPem,
    signatureAlgorithm: sha1
      ? "http://www.w3.org/2000/09/xmldsig#rsa-sha1"
      : "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256",
    canonicalizationAlgorithm: "http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
  });
  assinador.addReference({
    xpath: `//*[local-name(.)='${elemento}']`,
    transforms: [
      "http://www.w3.org/2000/09/xmldsig#enveloped-signature",
      "http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
    ],
    digestAlgorithm: sha1
      ? "http://www.w3.org/2000/09/xmldsig#sha1"
      : "http://www.w3.org/2001/04/xmlenc#sha256",
  });
  assinador.computeSignature(semAssinatura, {
    prefix: "ds",
    location: { reference: `//*[local-name(.)='${elemento}']`, action: "after" },
  });
  return assinador.getSignedXml();
}
