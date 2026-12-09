/** Só aceita caminho do próprio site; qualquer outra coisa vira o padrão. */
export function destinoSeguro(destino: string | undefined | null, padrao = "/painel"): string {
  if (!destino) return padrao;
  if (!destino.startsWith("/") || destino.startsWith("//") || destino.includes("\\")) {
    return padrao;
  }
  return destino;
}
