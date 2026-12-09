import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import type { atualizarContatoEntrada, contatoEntrada } from "@/shared/contratos/v1";
import { CHAVES } from "@/shared/lib/chaves-de-consulta";
import { atualizarContato, criarContato, excluirContato, listarContatos } from "../api/contatos";

export function useContatos(clienteId: string) {
  return useQuery({
    queryKey: CHAVES.contatos(clienteId),
    queryFn: ({ signal }) => listarContatos(clienteId, signal),
  });
}

export function useCriarContato(clienteId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (corpo: z.input<typeof contatoEntrada>) => criarContato(clienteId, corpo),
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES.contatos(clienteId) }),
  });
}

export function useAtualizarContato(clienteId: string, contatoId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (corpo: z.input<typeof atualizarContatoEntrada>) =>
      atualizarContato(clienteId, contatoId, corpo),
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES.contatos(clienteId) }),
  });
}

export function useExcluirContato(clienteId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (contatoId: string) => excluirContato(clienteId, contatoId),
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES.contatos(clienteId) }),
  });
}
