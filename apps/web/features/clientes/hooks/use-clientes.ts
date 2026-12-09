import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import type { atualizarClienteEntrada } from "@/shared/contratos/v1";
import { CHAVES } from "@/shared/lib/chaves-de-consulta";
import {
  atualizarCliente,
  buscarCliente,
  criarCliente,
  excluirCliente,
  listarClientes,
} from "../api/clientes";
import type { FiltrosDeClientes } from "../model/filtros";

export function useClientes(filtros: FiltrosDeClientes) {
  return useQuery({
    queryKey: [...CHAVES.clientes, "lista", filtros],
    queryFn: ({ signal }) => listarClientes(filtros, signal),
    // Ao trocar de página ou de filtro, a lista antiga fica na tela até a nova chegar.
    placeholderData: keepPreviousData,
  });
}

export function useCliente(id: string, ativo = true) {
  return useQuery({
    queryKey: CHAVES.cliente(id),
    queryFn: ({ signal }) => buscarCliente(id, signal),
    enabled: ativo,
  });
}

export function useCriarCliente() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: criarCliente,
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES.clientes }),
  });
}

export function useAtualizarCliente(id: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (corpo: z.input<typeof atualizarClienteEntrada>) => atualizarCliente(id, corpo),
    onSuccess: (atualizado) => {
      cliente.setQueryData(CHAVES.cliente(id), atualizado);
      return cliente.invalidateQueries({ queryKey: [...CHAVES.clientes, "lista"] });
    },
  });
}

export function useExcluirCliente(id: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: () => excluirCliente(id),
    onSuccess: () => {
      cliente.removeQueries({ queryKey: CHAVES.cliente(id) });
      return cliente.invalidateQueries({ queryKey: CHAVES.clientes });
    },
  });
}
