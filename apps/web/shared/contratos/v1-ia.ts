/** Contrato congelado da api/v1 da IA redatora (spec 017). */
import { TETO_MENSAL_DE_TEXTOS } from "@conforma/ia/teto";
import { z } from "zod";

export const TONS = ["formal", "proximo"] as const;
export { TETO_MENSAL_DE_TEXTOS };

export type Tom = (typeof TONS)[number];

/* ---------- Entradas ---------- */

export const atualizarIaEntrada = z
  .strictObject({ ligada: z.boolean().optional(), tom: z.enum(TONS).optional() })
  .refine((e) => Object.keys(e).length > 0, { message: "vazio" });

/* ---------- Respostas ---------- */

export type ConfigIa = {
  ligada: boolean;
  tom: Tom;
  /** Modelo em uso (IA_MODELO), para a tela dizer qual IA escreve. */
  modelo: string;
  teto: number;
  usadoNoMes: number;
};
export type UsoIa = { meses: { mes: string; chamadas: number; reservas: number }[] };

/* ---------- Rotas ---------- */

export const ROTAS_V1_IA = {
  ia: "/api/v1/ia", // GET → ConfigIa · PATCH atualizarIaEntrada (dono) → ConfigIa
  uso: "/api/v1/ia/uso", // GET → UsoIa
} as const;
