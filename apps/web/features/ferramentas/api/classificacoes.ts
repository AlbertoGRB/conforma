import { ROTAS_V1_FERRAMENTAS, type RespostaDaBusca } from "@/shared/contratos/v1-ferramentas";
import { chamarApi } from "@/shared/lib/chamar-api";

export function buscarClassificacoes(busca: string, sinal?: AbortSignal) {
  return chamarApi<RespostaDaBusca>(
    `${ROTAS_V1_FERRAMENTAS.classificacoes}?busca=${encodeURIComponent(busca)}`,
    { sinal },
  );
}
