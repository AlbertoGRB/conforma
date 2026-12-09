import type { z } from "zod";
import {
  ROTAS_V1_ENTRADA,
  type Lote,
  type LoteCriado,
  type criarLoteEntrada,
} from "@/shared/contratos/v1-entrada";
import { chamarApi, chamarApiLista } from "@/shared/lib/chamar-api";

export const LOTES_POR_PAGINA = 5;

export function criarLote(corpo: z.input<typeof criarLoteEntrada>) {
  return chamarApi<LoteCriado>(ROTAS_V1_ENTRADA.lotes, { metodo: "POST", corpo });
}

export function avisarQueEnviou(id: string) {
  return chamarApi<Lote>(ROTAS_V1_ENTRADA.loteEnviado(id), { metodo: "POST" });
}

export function buscarLote(id: string, sinal?: AbortSignal) {
  return chamarApi<Lote>(ROTAS_V1_ENTRADA.lote(id), { sinal });
}

export function listarLotes(pagina: number, sinal?: AbortSignal) {
  const consulta = new URLSearchParams({
    pagina: String(pagina),
    porPagina: String(LOTES_POR_PAGINA),
  });
  return chamarApiLista<Lote>(`${ROTAS_V1_ENTRADA.lotes}?${consulta}`, { sinal });
}
