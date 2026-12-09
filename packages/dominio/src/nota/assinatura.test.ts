import { describe, expect, it } from "vitest";
import { conferirAssinatura } from "./index.ts";
import { assinarNotaDeTeste, gerarCertificadoDeTeste } from "./amostras/assinatura-de-teste.ts";
import { lerAmostra } from "./amostras/ler-amostra.ts";

const certificado = gerarCertificadoDeTeste();
const outroCertificado = gerarCertificadoDeTeste("Outro Certificado");
const nfe = lerAmostra("sinteticas", "nota-18300-correta.xml");
const nfse = lerAmostra("sinteticas", "nota-500-nfse-correta.xml");

describe("conferirAssinatura", () => {
  it("vale para NF-e assinada com SHA-1, como a Receita usa", () => {
    expect(conferirAssinatura(assinarNotaDeTeste(nfe, certificado, true))).toBe("valida");
  });

  it("vale para NF-e e NFS-e assinadas com SHA-256", () => {
    expect(conferirAssinatura(assinarNotaDeTeste(nfe, certificado))).toBe("valida");
    expect(conferirAssinatura(assinarNotaDeTeste(nfse, certificado))).toBe("valida");
  });

  it("aceita os bytes do XML", () => {
    expect(conferirAssinatura(Buffer.from(assinarNotaDeTeste(nfe, certificado)))).toBe("valida");
  });

  it("dá ausente quando a nota não tem assinatura", () => {
    const semAssinatura = nfe.replace(/<ds:Signature[\s\S]*?<\/ds:Signature>/, "");
    expect(semAssinatura).not.toContain("Signature");
    expect(conferirAssinatura(semAssinatura)).toBe("ausente");
    expect(conferirAssinatura(nfse.replace(/<ds:Signature[\s\S]*?<\/ds:Signature>/, ""))).toBe(
      "ausente",
    );
  });

  it("dá inválida para a assinatura de enfeite das amostras", () => {
    expect(conferirAssinatura(nfe)).toBe("invalida");
    expect(conferirAssinatura(nfse)).toBe("invalida");
  });

  it("um centavo alterado invalida", () => {
    const assinada = assinarNotaDeTeste(nfe, certificado);
    expect(assinada).toContain("<vNF>1250.00</vNF>");
    expect(conferirAssinatura(assinada.replace("<vNF>1250.00</vNF>", "<vNF>1250.01</vNF>"))).toBe(
      "invalida",
    );
    const nfseAssinada = assinarNotaDeTeste(nfse, certificado);
    expect(
      conferirAssinatura(nfseAssinada.replace("<vServ>1000.00</vServ>", "<vServ>1000.01</vServ>")),
    ).toBe("invalida");
  });

  it("certificado trocado invalida", () => {
    const assinada = assinarNotaDeTeste(nfe, certificado);
    const trocada = assinada.replace(
      certificado.certificadoBase64,
      outroCertificado.certificadoBase64,
    );
    expect(trocada).not.toBe(assinada);
    expect(conferirAssinatura(trocada)).toBe("invalida");
  });

  it("valor da assinatura adulterado invalida", () => {
    const assinada = assinarNotaDeTeste(nfe, certificado);
    const adulterada = assinada.replace(
      /<ds:SignatureValue>(.)/,
      (_, primeiro: string) => `<ds:SignatureValue>${primeiro === "A" ? "B" : "A"}`,
    );
    expect(conferirAssinatura(adulterada)).toBe("invalida");
  });

  it("assinatura de outra nota não vale", () => {
    const outra = assinarNotaDeTeste(
      nfe.replace(/<nNF>\d+<\/nNF>/, "<nNF>1</nNF>").replace(/Id="NFe(\d{43})\d"/, 'Id="NFe$11"'),
      certificado,
    );
    const assinatura = (xml: string) => /<ds:Signature[\s\S]*?<\/ds:Signature>/.exec(xml)![0];
    const minha = assinarNotaDeTeste(nfe, certificado);
    expect(conferirAssinatura(minha.replace(assinatura(minha), assinatura(outra)))).toBe(
      "invalida",
    );
  });

  it("nota forjada com o mesmo Id da assinada não passa", () => {
    const assinada = assinarNotaDeTeste(nfe, certificado);
    const inf = /<infNFe[\s\S]*?<\/infNFe>/.exec(assinada)![0];
    const forjada = inf.replace("<vNF>1250.00</vNF>", "<vNF>1.00</vNF>");
    expect(conferirAssinatura(assinada.replace(inf, `${forjada}${inf}`))).toBe("invalida");
  });

  it("assinatura de outro bloco, que não cobre o infNFe, não vale", () => {
    const assinada = assinarNotaDeTeste(nfe, certificado);
    const apontaParaOutroLado = assinada.replace(/(<ds:Reference URI=")#[^"]+/, "$1#outro");
    expect(conferirAssinatura(apontaParaOutroLado)).toBe("invalida");
  });

  it("nunca lança, mesmo com lixo", () => {
    for (const lixo of [
      "",
      "%PDF-1.4",
      "<a>",
      "<NFe",
      "\u0000\u0001",
      Buffer.from([0xff, 0xfe, 0x00]),
    ]) {
      expect(["invalida", "ausente"]).toContain(conferirAssinatura(lixo));
    }
  });
});
