import {
  ROTAS_V1_ENTRADA,
  type LinkEnvio,
  type LinkEnvioCriado,
  type criarLinkEnvioEntrada,
} from "@/shared/contratos/v1-entrada";
import type { z } from "zod";
import { chamarApi } from "@/shared/lib/chamar-api";

export function listarLinks(clienteId: string, sinal?: AbortSignal) {
  return chamarApi<LinkEnvio[]>(ROTAS_V1_ENTRADA.linksDoCliente(clienteId), { sinal });
}

export function criarLink(clienteId: string, corpo: z.input<typeof criarLinkEnvioEntrada>) {
  return chamarApi<LinkEnvioCriado>(ROTAS_V1_ENTRADA.linksDoCliente(clienteId), {
    metodo: "POST",
    corpo,
  });
}

export function revogarLink(id: string) {
  return chamarApi(ROTAS_V1_ENTRADA.linkEnvio(id), { metodo: "DELETE" });
}
