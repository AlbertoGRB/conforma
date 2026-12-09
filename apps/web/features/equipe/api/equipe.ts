import type { z } from "zod";
import {
  ROTAS_V1,
  type ConviteEnviado,
  type ConviteParaCadastro,
  type Equipe,
  type Eu,
  type Papel,
  type convidarEntrada,
  type criarContaPeloConviteEntrada,
} from "@/shared/contratos/v1";
import { chamarApi } from "@/shared/lib/chamar-api";

export function buscarEquipe(sinal?: AbortSignal) {
  return chamarApi<Equipe>(ROTAS_V1.equipe, { sinal });
}

export function convidar(corpo: z.input<typeof convidarEntrada>) {
  return chamarApi<ConviteEnviado>(ROTAS_V1.convites, { metodo: "POST", corpo });
}

export function reenviarConvite(id: string) {
  return chamarApi<ConviteEnviado>(ROTAS_V1.reenviarConvite(id), { metodo: "POST" });
}

export function cancelarConvite(id: string) {
  return chamarApi(ROTAS_V1.convite(id), { metodo: "DELETE" });
}

export function mudarPapel(usuarioId: string, papel: Papel) {
  return chamarApi(ROTAS_V1.membro(usuarioId), { metodo: "PATCH", corpo: { papel } });
}

export function removerMembro(usuarioId: string) {
  return chamarApi(ROTAS_V1.membro(usuarioId), { metodo: "DELETE" });
}

export function aceitarConvite(token: string) {
  return chamarApi<Eu>(ROTAS_V1.aceitarConvite, { metodo: "POST", corpo: { token } });
}

export function consultarConvite(token: string) {
  return chamarApi<ConviteParaCadastro>(ROTAS_V1.consultarConvite, {
    metodo: "POST",
    corpo: { token },
  });
}

export function criarContaPeloConvite(corpo: z.input<typeof criarContaPeloConviteEntrada>) {
  return chamarApi<Eu>(ROTAS_V1.criarContaPeloConvite, { metodo: "POST", corpo });
}
