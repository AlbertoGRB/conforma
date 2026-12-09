import type { z } from "zod";
import {
  ROTAS_V1,
  type Cliente,
  type atualizarClienteEntrada,
  type criarClienteEntrada,
} from "@/shared/contratos/v1";
import { chamarApi, chamarApiLista } from "@/shared/lib/chamar-api";
import { paraQueryString, type FiltrosDeClientes } from "../model/filtros";

export function listarClientes(filtros: FiltrosDeClientes, sinal?: AbortSignal) {
  const consulta = paraQueryString(filtros);
  return chamarApiLista<Cliente>(
    consulta ? `${ROTAS_V1.clientes}?${consulta}` : ROTAS_V1.clientes,
    {
      sinal,
    },
  );
}

export function buscarCliente(id: string, sinal?: AbortSignal) {
  return chamarApi<Cliente>(ROTAS_V1.cliente(id), { sinal });
}

export function criarCliente(corpo: z.input<typeof criarClienteEntrada>) {
  return chamarApi<Cliente>(ROTAS_V1.clientes, { metodo: "POST", corpo });
}

export function atualizarCliente(id: string, corpo: z.input<typeof atualizarClienteEntrada>) {
  return chamarApi<Cliente>(ROTAS_V1.cliente(id), { metodo: "PATCH", corpo });
}

export function excluirCliente(id: string) {
  return chamarApi(ROTAS_V1.cliente(id), { metodo: "DELETE" });
}
