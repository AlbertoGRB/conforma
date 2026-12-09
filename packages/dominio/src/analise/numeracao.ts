/** Buracos na numeração de NF-e e NFC-e: entre dois números conhecidos, o que falta. Nunca extrapola. */
export function buracosDeNumeracao(numeros: bigint[]): { de: bigint; ate: bigint }[] {
  const ordenados = [...new Set(numeros)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const buracos: { de: bigint; ate: bigint }[] = [];
  for (let i = 1; i < ordenados.length; i++) {
    const anterior = ordenados[i - 1] as bigint;
    const atual = ordenados[i] as bigint;
    if (atual - anterior > 1n) buracos.push({ de: anterior + 1n, ate: atual - 1n });
  }
  return buracos;
}
