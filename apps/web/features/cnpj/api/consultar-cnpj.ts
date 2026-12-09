import { ROTAS_V1, type ConsultaCnpj } from "@/shared/contratos/v1";
import { chamarApi } from "@/shared/lib/chamar-api";

export function consultarCnpj(cnpjNormalizado: string, sinal?: AbortSignal) {
  return chamarApi<ConsultaCnpj>(ROTAS_V1.cnpj(cnpjNormalizado), { sinal });
}
