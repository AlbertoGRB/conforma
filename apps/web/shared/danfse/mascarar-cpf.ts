/**
 * Máscara de CPF aplicada no navegador, antes do gerador de DANFSe (spec 006, decisão 2).
 * O CPF mascarado tem as mesmas 11 posições do original, sem pontuação: `***456789**`.
 * Um gerador que recebe 11 posições não estranha o formato, e o PDF mostra `***.456.789-**`.
 */
const SEM_CPF = "***********";

function mascarar(texto: string): string {
  const digitos = texto.replace(/\D/g, "");
  return digitos.length === 11 ? `***${digitos.slice(3, 9)}**` : SEM_CPF;
}

function lerXml(xml: string): Document {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) throw new Error("XML inválido");
  return doc;
}

function elementosCpf(doc: Document): Element[] {
  return Array.from(doc.getElementsByTagName("*")).filter((e) => e.localName === "CPF");
}

/**
 * Troca o conteúdo de todo elemento `CPF` (tomador, intermediário, prestador). Conteúdo fora do
 * formato de 11 dígitos vira 11 asteriscos: nunca passa adiante. XML malformado lança erro, em vez
 * de seguir sem máscara.
 */
export function mascararCpfDoXml(xml: string): string {
  const doc = lerXml(xml);
  for (const e of elementosCpf(doc)) e.textContent = mascarar(e.textContent ?? "");
  return new XMLSerializer().serializeToString(doc);
}

/** Quantos CPFs o XML traz. A tela só oferece "Mostrar CPF" quando é maior que zero. */
export function contarCpfNoXml(xml: string): number {
  return elementosCpf(lerXml(xml)).length;
}
