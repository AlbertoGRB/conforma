import type { z } from "zod";
import { ROTAS_V1_IA, type ConfigIa, type atualizarIaEntrada } from "@/shared/contratos/v1-ia";
import { chamarApi } from "@/shared/lib/chamar-api";

export function buscarConfigIa(sinal?: AbortSignal) {
  return chamarApi<ConfigIa>(ROTAS_V1_IA.ia, { sinal });
}

export function atualizarConfigIa(corpo: z.input<typeof atualizarIaEntrada>) {
  return chamarApi<ConfigIa>(ROTAS_V1_IA.ia, { metodo: "PATCH", corpo });
}
