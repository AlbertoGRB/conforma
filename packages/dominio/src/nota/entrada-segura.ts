export const TAMANHO_MAXIMO = 5 * 1024 * 1024;

export type Preparo =
  | { texto: string }
  | { recusa: "arquivo_grande" | "dtd_ou_entidade" | "estrutura_profunda" | "nao_e_nota" };

const PROFUNDIDADE_MAXIMA = 100;
const DTD_OU_ENTIDADE = /<!\s*(?:DOCTYPE|ENTITY|ELEMENT|ATTLIST|NOTATION)/i;

function decodificar(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  if (bytes.includes(0)) return null;
  const cabecalho = new TextDecoder("latin1").decode(bytes.subarray(0, 120));
  const latim1 = /<\?xml[^>]*encoding\s*=\s*["']iso-8859-1["']/i.test(cabecalho);
  return new TextDecoder(latim1 ? "iso-8859-1" : "utf-8").decode(bytes);
}

/** Conta o aninhamento sem montar árvore: o parser gasta segundos num arquivo de 5 MB só de elementos abertos. */
function fundoDemais(texto: string): boolean {
  let profundidade = 0;
  let i = texto.indexOf("<");
  while (i !== -1) {
    const proximo = texto[i + 1];
    let fim: number;
    if (texto.startsWith("<!--", i)) fim = texto.indexOf("-->", i + 4);
    else if (texto.startsWith("<![CDATA[", i)) fim = texto.indexOf("]]>", i + 9);
    else {
      fim = texto.indexOf(">", i + 1);
      if (fim !== -1 && proximo !== "!" && proximo !== "?") {
        if (proximo === "/") profundidade--;
        else if (texto[fim - 1] !== "/" && ++profundidade > PROFUNDIDADE_MAXIMA) return true;
      }
    }
    if (fim === -1) return false;
    i = texto.indexOf("<", fim);
  }
  return false;
}

/** Tudo o que recusa o arquivo antes de ele chegar ao parser: tamanho, DTD e entidade. */
export function prepararEntrada(xml: string | Uint8Array): Preparo {
  const tamanho = typeof xml === "string" ? Buffer.byteLength(xml, "utf8") : xml.byteLength;
  if (tamanho > TAMANHO_MAXIMO) return { recusa: "arquivo_grande" };
  const texto = typeof xml === "string" ? xml : decodificar(xml);
  if (texto === null) return { recusa: "nao_e_nota" };
  if (DTD_OU_ENTIDADE.test(texto)) return { recusa: "dtd_ou_entidade" };
  if (fundoDemais(texto)) return { recusa: "estrutura_profunda" };
  return { texto: texto.replace(new RegExp("^\uFEFF"), "") };
}
