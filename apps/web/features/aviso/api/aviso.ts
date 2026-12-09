import type { Cliente, Contato } from "@/shared/contratos/v1";
import { ROTAS_V1 } from "@/shared/contratos/v1";
import {
  ROTAS_V1_AVISO,
  type Aviso,
  type AvisoComTexto,
  type RascunhoDoAviso,
  type rascunhoDoAvisoEntrada,
  type enviarAvisoEntrada,
} from "@/shared/contratos/v1-aviso";
import { ROTAS_V1_WHATSAPP, type ConfigWhatsapp } from "@/shared/contratos/v1-whatsapp";
import { chamarApi } from "@/shared/lib/chamar-api";
import type { z } from "zod";

export function buscarCliente(id: string, sinal?: AbortSignal) {
  return chamarApi<Cliente>(ROTAS_V1.cliente(id), { sinal });
}

export function listarContatos(clienteId: string, sinal?: AbortSignal) {
  return chamarApi<Contato[]>(ROTAS_V1.contatos(clienteId), { sinal });
}

export function buscarWhatsapp(sinal?: AbortSignal) {
  return chamarApi<ConfigWhatsapp>(ROTAS_V1_WHATSAPP.whatsapp, { sinal });
}

export function pedirRascunho(corpo: z.input<typeof rascunhoDoAvisoEntrada>) {
  return chamarApi<RascunhoDoAviso>(ROTAS_V1_AVISO.rascunho, { metodo: "POST", corpo });
}

/** A mesma chave devolve o mesmo aviso: o duplo clique e a repetição por rede não duplicam. */
export function enviarAviso(corpo: z.input<typeof enviarAvisoEntrada>, chave: string) {
  return chamarApi<Aviso>(ROTAS_V1_AVISO.avisos, {
    metodo: "POST",
    corpo,
    cabecalhos: { "Idempotency-Key": chave },
  });
}

export function buscarAviso(id: string, sinal?: AbortSignal) {
  return chamarApi<AvisoComTexto>(ROTAS_V1_AVISO.aviso(id), { sinal });
}
