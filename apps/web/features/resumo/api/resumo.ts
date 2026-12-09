import type { z } from "zod";
import {
  ROTAS_V1_RESUMO,
  type PreferenciaDoResumo,
  type PedidoDeCodigoDoResumo,
  type ResultadoDoDescadastro,
  type ResumoDeHoje,
  type confirmarTelefoneDoResumoEntrada,
  type descadastrarDoResumoEntrada,
  type pedirCodigoDoResumoEntrada,
  type salvarPreferenciaDoResumoEntrada,
} from "@/shared/contratos/v1-resumo";
import { chamarApi } from "@/shared/lib/chamar-api";

export function buscarResumoDeHoje(sinal?: AbortSignal) {
  return chamarApi<ResumoDeHoje>(ROTAS_V1_RESUMO.resumo, { sinal });
}

export function buscarPreferenciaDoResumo(sinal?: AbortSignal) {
  return chamarApi<PreferenciaDoResumo>(ROTAS_V1_RESUMO.preferencias, { sinal });
}

export function salvarPreferenciaDoResumo(corpo: z.input<typeof salvarPreferenciaDoResumoEntrada>) {
  return chamarApi<PreferenciaDoResumo>(ROTAS_V1_RESUMO.preferencias, { metodo: "PUT", corpo });
}

export function pedirCodigoDoResumo(corpo: z.input<typeof pedirCodigoDoResumoEntrada>) {
  return chamarApi<PedidoDeCodigoDoResumo>(ROTAS_V1_RESUMO.codigoWhatsapp, {
    metodo: "POST",
    corpo,
  });
}

export function confirmarTelefoneDoResumo(corpo: z.input<typeof confirmarTelefoneDoResumoEntrada>) {
  return chamarApi<PreferenciaDoResumo>(ROTAS_V1_RESUMO.confirmarWhatsapp, {
    metodo: "POST",
    corpo,
  });
}

export function descadastrarDoResumo(corpo: z.input<typeof descadastrarDoResumoEntrada>) {
  return chamarApi<ResultadoDoDescadastro>(ROTAS_V1_RESUMO.descadastro, {
    metodo: "POST",
    corpo,
  });
}
