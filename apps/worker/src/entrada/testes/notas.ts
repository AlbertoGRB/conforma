import {
  assinarNotaDeTeste,
  gerarCertificadoDeTeste,
} from "../../../../../packages/dominio/src/nota/amostras/assinatura-de-teste.ts";
import { lerAmostra } from "../../../../../packages/dominio/src/nota/amostras/ler-amostra.ts";

export const NFE_BASE = lerAmostra("sinteticas", "nota-18300-correta.xml");
export const NFSE_BASE = lerAmostra("sinteticas", "nota-500-nfse-correta.xml");
const CNPJ_DA_AMOSTRA = "11111111000111";
const CNPJ_DO_DESTINATARIO = "22222222000122";

/** CNPJ numérico válido a partir de um número de 8 dígitos. */
export function cnpjDe(numero: number): string {
  const base = `${String(numero).padStart(8, "0")}0001`;
  const pesos = [
    [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
    [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
  ];
  let digitos = base;
  for (const peso of pesos) {
    const soma = [...digitos].reduce((a, d, i) => a + Number(d) * peso[i]!, 0);
    const resto = soma % 11;
    digitos += String(resto < 2 ? 0 : 11 - resto);
  }
  return digitos;
}

/** NF-e sintética de um emitente e destinatário, com a chave coerente com o CNPJ do emitente. */
export function nfe(
  emitente: string,
  sequencia: number,
  opcoes: { destinatario?: string; emissao?: string; assinada?: boolean } = {},
): string {
  const chave = `352611${emitente}55001${String(sequencia).padStart(9, "0")}100000000${sequencia % 10}`;
  let xml = NFE_BASE.replace(/Id="NFe\d{44}"/, `Id="NFe${chave}"`)
    .replace(/<nNF>\d+<\/nNF>/, `<nNF>${sequencia}</nNF>`)
    .replaceAll(CNPJ_DA_AMOSTRA, emitente)
    .replaceAll(CNPJ_DO_DESTINATARIO, opcoes.destinatario ?? CNPJ_DO_DESTINATARIO);
  if (opcoes.emissao)
    xml = xml.replace(/<dhEmi>[^<]+<\/dhEmi>/, `<dhEmi>${opcoes.emissao}</dhEmi>`);
  return opcoes.assinada ? assinar(xml) : xml;
}

export const chaveDaNfe = (xml: string) => /Id="NFe(\d{44})"/.exec(xml)![1]!;

let certificado: ReturnType<typeof gerarCertificadoDeTeste> | null = null;
export const assinar = (xml: string) =>
  assinarNotaDeTeste(xml, (certificado ??= gerarCertificadoDeTeste()));

export const semAssinatura = (xml: string) =>
  xml.replace(/<ds:Signature[\s\S]*?<\/ds:Signature>/, "");

export function eventoDeCancelamento(chave: string): string {
  return `<?xml version="1.0"?><procEventoNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><evento versao="1.00"><infEvento Id="ID110111${chave}01"><cOrgao>35</cOrgao><tpAmb>2</tpAmb><CNPJ>${chave.slice(6, 20)}</CNPJ><chNFe>${chave}</chNFe><tpEvento>110111</tpEvento><nSeqEvento>1</nSeqEvento></infEvento></evento></procEventoNFe>`;
}
