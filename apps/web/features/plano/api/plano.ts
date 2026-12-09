import type { z } from "zod";
import {
  ROTAS_V1_PLANO,
  type Cobranca,
  type Conta,
  type FaturaCriada,
  type PainelDoPlano,
  type assinarEntrada,
  type cancelarEntrada,
  type trocarPlanoEntrada,
} from "@/shared/contratos/v1-plano";
import { chamarApi, chamarApiLista } from "@/shared/lib/chamar-api";

export function buscarPainelDoPlano(sinal?: AbortSignal) {
  return chamarApi<PainelDoPlano>(ROTAS_V1_PLANO.plano, { sinal });
}

export function assinarPlano(corpo: z.input<typeof assinarEntrada>) {
  return chamarApi<FaturaCriada>(ROTAS_V1_PLANO.assinar, { metodo: "POST", corpo });
}

export function trocarDePlano(corpo: z.input<typeof trocarPlanoEntrada>) {
  return chamarApi<Conta>(ROTAS_V1_PLANO.plano, { metodo: "PATCH", corpo });
}

export function cancelarPlano(corpo: z.input<typeof cancelarEntrada>) {
  return chamarApi<Conta>(ROTAS_V1_PLANO.cancelar, { metodo: "POST", corpo });
}

export function listarCobrancas(pagina: number, sinal?: AbortSignal) {
  return chamarApiLista<Cobranca>(`${ROTAS_V1_PLANO.cobrancas}?pagina=${pagina}`, { sinal });
}
