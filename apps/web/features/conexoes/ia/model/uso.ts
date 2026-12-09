export const CHAVES_DA_IA = {
  config: ["ia", "config"] as const,
};

/** 0 a 100, para o texto da barra; nunca passa de 100 nem fica negativo. */
export function percentualDoUso(usado: number, teto: number): number {
  if (teto <= 0) return 100;
  return Math.min(100, Math.max(0, Math.round((usado / teto) * 100)));
}

export function tetoAtingido(usado: number, teto: number): boolean {
  return usado >= teto;
}
