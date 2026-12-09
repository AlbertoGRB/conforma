import type { z } from "zod";
import {
  ROTAS_V1_AJUDA,
  type perguntarEntrada,
  type RespostaDoAssistente,
} from "@/shared/contratos/v1-ajuda";
import { chamarApi } from "@/shared/lib/chamar-api";

export function perguntar(corpo: z.input<typeof perguntarEntrada>) {
  return chamarApi<RespostaDoAssistente>(ROTAS_V1_AJUDA.perguntas, { metodo: "POST", corpo });
}
