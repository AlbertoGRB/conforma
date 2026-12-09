import type { z } from "zod";
import {
  ROTAS_V1,
  type Eu,
  type criarContaEntrada,
  type entrarEntrada,
  type esqueciSenhaEntrada,
  type novaSenhaEntrada,
} from "@/shared/contratos/v1";
import { chamarApi } from "@/shared/lib/chamar-api";

export function buscarEu(sinal?: AbortSignal) {
  return chamarApi<Eu>(ROTAS_V1.eu, { sinal });
}

export function entrar(corpo: z.input<typeof entrarEntrada>) {
  return chamarApi<Eu>(ROTAS_V1.entrar, { metodo: "POST", corpo });
}

export function sair() {
  return chamarApi(ROTAS_V1.sessao, { metodo: "DELETE" });
}

export function criarConta(corpo: z.input<typeof criarContaEntrada>) {
  return chamarApi<{ confirmarEmail: boolean }>(ROTAS_V1.criarConta, { metodo: "POST", corpo });
}

export function pedirNovaSenha(corpo: z.input<typeof esqueciSenhaEntrada>) {
  return chamarApi(ROTAS_V1.esqueciSenha, { metodo: "POST", corpo });
}

export function trocarSenha(corpo: z.input<typeof novaSenhaEntrada>) {
  return chamarApi(ROTAS_V1.novaSenha, { metodo: "PATCH", corpo });
}
