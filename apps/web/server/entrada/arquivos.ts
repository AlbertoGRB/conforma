import { ErroDeRota } from "../erros";

export type TipoDeArquivo = "zip" | "xml";

/** Só `.xml` e `.zip` entram, pelo sufixo do nome. */
export function tipoPeloNome(nome: string): TipoDeArquivo | null {
  const sufixo = /\.(xml|zip)$/i.exec(nome)?.[1]?.toLowerCase();
  return sufixo === "xml" || sufixo === "zip" ? sufixo : null;
}

export const tipoMime = (tipo: TipoDeArquivo) =>
  tipo === "zip" ? "application/zip" : "application/xml";

/** Nome que o Storage aceita sem surpresa: sem pasta, sem acento, sem símbolo, com o sufixo no fim. */
export function nomeSeguro(nome: string): string {
  const ultimo = nome.split(/[\/]/).pop() ?? "";
  const limpo = ultimo
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^[._]+/, "");
  const sufixo = /\.(xml|zip)$/i.exec(limpo)?.[0].toLowerCase() ?? "";
  const corpo = sufixo ? limpo.slice(0, -sufixo.length) : limpo;
  return `${corpo.slice(0, 80) || "arquivo"}${sufixo}`;
}

/** `<escritório>/<lote>/<n>-<nome>`: o número mantém dois arquivos de mesmo nome em caminhos diferentes. */
export function caminhoDoArquivo(
  escritorioId: string,
  loteId: string,
  indice: number,
  nome: string,
): string {
  return `${escritorioId}/${loteId}/${String(indice + 1).padStart(4, "0")}-${nomeSeguro(nome)}`;
}

export function recusarArquivo(campo: string, codigo: string): ErroDeRota {
  return new ErroDeRota("VALIDACAO", "Só arquivos .xml e .zip são aceitos.", [{ campo, codigo }]);
}
