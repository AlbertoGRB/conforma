import type { RegimeCliente } from "../cnpj/index.ts";

/**
 * O enquadramento detalha o regime do cliente. A análise, os avisos e o relatório continuam lendo só
 * o regime; o banco mantém os dois coerentes (migração 20261130100000).
 */
export const ENQUADRAMENTOS = [
  "lucro_real",
  "lucro_presumido",
  "real_ou_presumido",
  "simples",
  "simples_hibrido",
  "mei",
] as const;

export type Enquadramento = (typeof ENQUADRAMENTOS)[number];

const REGIME_DO_ENQUADRAMENTO: Record<Enquadramento, RegimeCliente> = {
  lucro_real: "regular",
  lucro_presumido: "regular",
  real_ou_presumido: "regular",
  simples: "simples",
  simples_hibrido: "simples",
  mei: "mei",
};

const PADRAO_DO_REGIME: Record<RegimeCliente, Enquadramento> = {
  regular: "real_ou_presumido",
  simples: "simples",
  mei: "mei",
};

export function regimeDoEnquadramento(enquadramento: Enquadramento): RegimeCliente {
  return REGIME_DO_ENQUADRAMENTO[enquadramento];
}

/** O que vale quando só se sabe o regime (consulta de CNPJ, XML ou cadastro antigo). */
export function enquadramentoPadrao(regime: RegimeCliente): Enquadramento {
  return PADRAO_DO_REGIME[regime];
}
