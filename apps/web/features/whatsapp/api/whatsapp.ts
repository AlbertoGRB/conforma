import type { z } from "zod";
import {
  ROTAS_V1_WHATSAPP,
  type ConfigWhatsapp,
  type MensagemHistorico,
  type QrCode,
  type SituacaoDoQr,
  type atualizarWhatsappEntrada,
  type testeWhatsappEntrada,
} from "@/shared/contratos/v1-whatsapp";
import { chamarApi, chamarApiLista } from "@/shared/lib/chamar-api";
import { paraQueryString, type FiltrosDoHistorico } from "../model/whatsapp";

export function buscarConfigWhatsapp(sinal?: AbortSignal) {
  return chamarApi<ConfigWhatsapp>(ROTAS_V1_WHATSAPP.whatsapp, { sinal });
}

export function atualizarConfigWhatsapp(corpo: z.input<typeof atualizarWhatsappEntrada>) {
  return chamarApi<ConfigWhatsapp>(ROTAS_V1_WHATSAPP.whatsapp, { metodo: "PATCH", corpo });
}

export function desconectarWhatsapp() {
  return chamarApi(ROTAS_V1_WHATSAPP.whatsapp, { metodo: "DELETE" });
}

export function conectarWhatsapp() {
  return chamarApi<QrCode>(ROTAS_V1_WHATSAPP.conectar, {
    metodo: "POST",
    corpo: { confirmoNumeroDedicado: true },
  });
}

export function buscarQr(sinal?: AbortSignal) {
  return chamarApi<SituacaoDoQr>(ROTAS_V1_WHATSAPP.qr, { sinal });
}

export function enviarTeste(corpo: z.input<typeof testeWhatsappEntrada>) {
  return chamarApi(ROTAS_V1_WHATSAPP.teste, { metodo: "POST", corpo });
}

export function listarMensagens(filtros: FiltrosDoHistorico, sinal?: AbortSignal) {
  const consulta = paraQueryString(filtros);
  return chamarApiLista<MensagemHistorico>(
    consulta ? `${ROTAS_V1_WHATSAPP.mensagens}?${consulta}` : ROTAS_V1_WHATSAPP.mensagens,
    { sinal },
  );
}
