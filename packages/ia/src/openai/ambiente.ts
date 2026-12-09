import OpenAI from "openai";
import type { ExplicadorIA } from "@conforma/dominio/ajuda";
import type { RedatorIA } from "@conforma/dominio/redacao";
import { MODELO_PADRAO, TEMPO_LIMITE_MS } from "./cliente.ts";
import { criarExplicadorOpenAI } from "./explicador.ts";
import { criarRedatorOpenAI } from "./redator.ts";

export type IaDaOpenAI = {
  /** Nulos quando não há chave: todo texto sai da reserva e o assistente responde pelo manual. */
  redator: RedatorIA | null;
  explicador: ExplicadorIA | null;
  modelo: string;
};

/**
 * Monta o redator e o explicador a partir do ambiente do processo que chama. Quem chama passa o
 * `process.env`: este é o único código que interpreta `OPENAI_API_KEY` e `IA_MODELO`.
 */
export function montarIaDaOpenAI(ambiente: Record<string, string | undefined>): IaDaOpenAI {
  const modelo = ambiente["IA_MODELO"] || MODELO_PADRAO;
  const chave = ambiente["OPENAI_API_KEY"];
  if (!chave) return { redator: null, explicador: null, modelo };
  const cliente = new OpenAI({ apiKey: chave, maxRetries: 0, timeout: TEMPO_LIMITE_MS });
  return {
    redator: criarRedatorOpenAI({ cliente, modelo }),
    explicador: criarExplicadorOpenAI({ cliente, modelo }),
    modelo,
  };
}
