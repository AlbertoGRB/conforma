import {
  ROTAS_V1_ENTRADA,
  type ItemQuarentena,
  type MotivoQuarentena,
  type ResultadoDaLiberacao,
} from "@/shared/contratos/v1-entrada";
import { chamarApi, chamarApiLista } from "@/shared/lib/chamar-api";

export function listarQuarentena(
  filtros: { motivo?: MotivoQuarentena | undefined; pagina: number },
  sinal?: AbortSignal,
) {
  const consulta = new URLSearchParams({ pagina: String(filtros.pagina) });
  if (filtros.motivo) consulta.set("motivo", filtros.motivo);
  return chamarApiLista<ItemQuarentena>(`${ROTAS_V1_ENTRADA.quarentena}?${consulta}`, { sinal });
}

export function liberarDaQuarentena(id: string) {
  return chamarApi<ResultadoDaLiberacao>(ROTAS_V1_ENTRADA.liberar(id), { metodo: "POST" });
}

export function descartarDaQuarentena(id: string) {
  return chamarApi(ROTAS_V1_ENTRADA.descartar(id), { metodo: "POST" });
}
