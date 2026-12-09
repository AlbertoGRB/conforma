// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contarCpfNoXml, mascararCpfDoXml } from "./mascarar-cpf";
import { conferirTamanhoDoXml, TETO_DO_XML_EM_BYTES, XmlGrandeDemais } from "./tamanho-do-xml";

const xml = readFileSync(join(import.meta.dirname, "fixtures", "nfse-tomador-pf.xml"), "utf8");
// CPF fictício da amostra (inválido de propósito para qualquer pessoa real).
const CPF = "12345678909";

function comTresCpfs(): string {
  return `<?xml version="1.0"?>
<NFSe xmlns="http://www.sped.fazenda.gov.br/nfse">
  <prest><CPF>11122233344</CPF></prest>
  <toma><CPF>${CPF}</CPF><xNome>Tomador Exemplo</xNome></toma>
  <interm><CPF>98765432100</CPF></interm>
  <emit><CNPJ>11222333000181</CNPJ></emit>
</NFSe>`;
}

describe("mascararCpfDoXml", () => {
  it("troca o CPF por 11 posições, com a mesma forma do gerador testado", () => {
    expect(xml).toContain(`<CPF>${CPF}</CPF>`);
    const mascarado = mascararCpfDoXml(xml);
    expect(mascarado).toContain("<CPF>***456789**</CPF>");
    expect(mascarado).not.toContain(CPF);
  });

  it("mascara tomador, intermediário e prestador pessoa física", () => {
    const mascarado = mascararCpfDoXml(comTresCpfs());
    expect(mascarado.match(/<CPF>\*\*\*\d{6}\*\*<\/CPF>/g)).toHaveLength(3);
    expect(mascarado).not.toMatch(/<CPF>\d/);
    expect(mascarado).toContain("<CPF>***222333**</CPF>");
    expect(mascarado).toContain("<CPF>***654321**</CPF>");
  });

  it("continua sendo XML válido e preserva o resto da nota", () => {
    const mascarado = mascararCpfDoXml(comTresCpfs());
    const doc = new DOMParser().parseFromString(mascarado, "application/xml");
    expect(doc.getElementsByTagName("parsererror")).toHaveLength(0);
    expect(mascarado).toContain("<CNPJ>11222333000181</CNPJ>");
    expect(mascarado).toContain("<xNome>Tomador Exemplo</xNome>");
  });

  it("CPF fora do formato de 11 dígitos vira 11 asteriscos, nunca passa por cima", () => {
    const sujo = "<NFSe><toma><CPF>123.456.789-09</CPF></toma><x><CPF>1234</CPF></x></NFSe>";
    const mascarado = mascararCpfDoXml(sujo);
    expect(mascarado).not.toContain("123.456");
    expect(mascarado).not.toContain("1234<");
    expect(mascarado.match(/<CPF>\*{11}<\/CPF>/g)).toHaveLength(1);
    expect(mascarado).toContain("<CPF>***456789**</CPF>");
  });

  it("não mexe em CNPJ nem em elementos que só começam com CPF", () => {
    const entrada = "<a><CNPJ>11222333000181</CNPJ><CPFCNPJ>12345678909</CPFCNPJ></a>";
    expect(mascararCpfDoXml(entrada)).toContain("<CPFCNPJ>12345678909</CPFCNPJ>");
    expect(mascararCpfDoXml(entrada)).toContain("<CNPJ>11222333000181</CNPJ>");
  });

  it("XML malformado é recusado em vez de seguir sem máscara", () => {
    expect(() => mascararCpfDoXml("<NFSe><CPF>12345678909</NFSe>")).toThrow(/XML inválido/);
  });

  it("conta os CPFs, para a tela saber se oferece 'Mostrar CPF'", () => {
    expect(contarCpfNoXml(comTresCpfs())).toBe(3);
    expect(contarCpfNoXml("<a><CNPJ>11222333000181</CNPJ></a>")).toBe(0);
  });
});

describe("conferirTamanhoDoXml", () => {
  it("recusa o que passa de 5 MiB antes de chegar ao WebAssembly", () => {
    expect(TETO_DO_XML_EM_BYTES).toBe(5 * 1024 * 1024);
    expect(() => conferirTamanhoDoXml("a".repeat(TETO_DO_XML_EM_BYTES))).not.toThrow();
    expect(() => conferirTamanhoDoXml("a".repeat(TETO_DO_XML_EM_BYTES + 1))).toThrow(
      XmlGrandeDemais,
    );
  });

  it("conta bytes, não letras", () => {
    const acentuado = "é".repeat(Math.floor(TETO_DO_XML_EM_BYTES / 2) + 1);
    expect(() => conferirTamanhoDoXml(acentuado)).toThrow(XmlGrandeDemais);
  });
});
