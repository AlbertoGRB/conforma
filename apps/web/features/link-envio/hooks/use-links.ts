import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { VALIDADES_DO_LINK_EM_DIAS } from "@/shared/contratos/v1-entrada";
import { criarLink, listarLinks, revogarLink } from "../api/links";
import { CHAVES_DOS_LINKS } from "../model/links";

export function useLinks(clienteId: string) {
  return useQuery({
    queryKey: CHAVES_DOS_LINKS.doCliente(clienteId),
    queryFn: ({ signal }) => listarLinks(clienteId, signal),
  });
}

export function useCriarLink(clienteId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (validadeDias: (typeof VALIDADES_DO_LINK_EM_DIAS)[number]) =>
      criarLink(clienteId, { validadeDias }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES_DOS_LINKS.doCliente(clienteId) }),
  });
}

export function useRevogarLink(clienteId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: revogarLink,
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES_DOS_LINKS.doCliente(clienteId) }),
  });
}
