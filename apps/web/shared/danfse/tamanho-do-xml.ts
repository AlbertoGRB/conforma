/** A 003 já recusa XML acima de 5 MiB; a tela confere de novo antes de acordar o WebAssembly. */
export const TETO_DO_XML_EM_BYTES = 5 * 1024 * 1024;

export class XmlGrandeDemais extends Error {
  constructor() {
    super("O XML passa de 5 MiB e não pode ser transformado em DANFSe.");
    this.name = "XmlGrandeDemais";
  }
}

export function conferirTamanhoDoXml(xml: string): void {
  if (new TextEncoder().encode(xml).byteLength > TETO_DO_XML_EM_BYTES) throw new XmlGrandeDemais();
}
