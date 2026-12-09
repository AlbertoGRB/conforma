import type { z } from "zod";
import {
  ROTAS_V1_ENTRADA,
  type ConfigEntrada,
  type atualizarEntradaEntrada,
  type trocarApelidoEntrada,
} from "@/shared/contratos/v1-entrada";
import { chamarApi } from "@/shared/lib/chamar-api";

export function buscarConfigEntrada(sinal?: AbortSignal) {
  return chamarApi<ConfigEntrada>(ROTAS_V1_ENTRADA.entrada, { sinal });
}

export function atualizarConfigEntrada(corpo: z.input<typeof atualizarEntradaEntrada>) {
  return chamarApi<ConfigEntrada>(ROTAS_V1_ENTRADA.entrada, { metodo: "PATCH", corpo });
}

export function trocarApelido(corpo: z.input<typeof trocarApelidoEntrada>) {
  return chamarApi<ConfigEntrada>(ROTAS_V1_ENTRADA.apelido, { metodo: "POST", corpo });
}
