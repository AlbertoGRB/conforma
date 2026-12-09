import {
  ROTAS_V1_EXPORTACAO,
  type ArquivoDaExportacao,
  type Exportacao,
} from "@/shared/contratos/v1-exportacao";
import { chamarApi } from "@/shared/lib/chamar-api";

export function listarExportacoes(sinal?: AbortSignal) {
  return chamarApi<Exportacao[]>(ROTAS_V1_EXPORTACAO.exportacoes, { sinal });
}

export function pedirExportacao() {
  return chamarApi<Exportacao>(ROTAS_V1_EXPORTACAO.exportacoes, { metodo: "POST", corpo: {} });
}

export function buscarArquivoDaExportacao(id: string) {
  return chamarApi<ArquivoDaExportacao>(ROTAS_V1_EXPORTACAO.arquivo(id));
}
