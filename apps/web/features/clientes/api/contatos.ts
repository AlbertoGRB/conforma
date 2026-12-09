import type { z } from "zod";
import {
  ROTAS_V1,
  type Contato,
  type atualizarContatoEntrada,
  type contatoEntrada,
} from "@/shared/contratos/v1";
import { chamarApi } from "@/shared/lib/chamar-api";

export function listarContatos(clienteId: string, sinal?: AbortSignal) {
  return chamarApi<Contato[]>(ROTAS_V1.contatos(clienteId), { sinal });
}

export function criarContato(clienteId: string, corpo: z.input<typeof contatoEntrada>) {
  return chamarApi<Contato>(ROTAS_V1.contatos(clienteId), { metodo: "POST", corpo });
}

export function atualizarContato(
  clienteId: string,
  contatoId: string,
  corpo: z.input<typeof atualizarContatoEntrada>,
) {
  return chamarApi<Contato>(ROTAS_V1.contato(clienteId, contatoId), { metodo: "PATCH", corpo });
}

export function excluirContato(clienteId: string, contatoId: string) {
  return chamarApi(ROTAS_V1.contato(clienteId, contatoId), { metodo: "DELETE" });
}
