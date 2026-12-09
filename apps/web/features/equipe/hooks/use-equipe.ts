import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Papel } from "@/shared/contratos/v1";
import { CHAVES } from "@/shared/lib/chaves-de-consulta";
import {
  aceitarConvite,
  buscarEquipe,
  cancelarConvite,
  consultarConvite,
  convidar,
  criarContaPeloConvite,
  mudarPapel,
  reenviarConvite,
  removerMembro,
} from "../api/equipe";

export function useEquipe() {
  return useQuery({
    queryKey: CHAVES.equipe,
    queryFn: ({ signal }) => buscarEquipe(signal),
  });
}

function useAtualizarEquipe<V, R>(funcao: (variaveis: V) => Promise<R>) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: funcao,
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES.equipe }),
  });
}

export const useConvidar = () => useAtualizarEquipe(convidar);
export const useReenviarConvite = () => useAtualizarEquipe(reenviarConvite);
export const useCancelarConvite = () => useAtualizarEquipe(cancelarConvite);
export const useRemoverMembro = () => {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: removerMembro,
    // Quem sai deixa de ser responsável por clientes, então a carteira também recarrega.
    onSuccess: async () => {
      await cliente.invalidateQueries({ queryKey: CHAVES.equipe });
      await cliente.invalidateQueries({ queryKey: CHAVES.clientes });
    },
  });
};
export const useMudarPapel = () =>
  useAtualizarEquipe(({ usuarioId, papel }: { usuarioId: string; papel: Papel }) =>
    mudarPapel(usuarioId, papel),
  );

/** O convite do link, lido uma vez: vencido ou usado responde erro e a tela não tenta de novo. */
export function useConviteDoLink(token: string) {
  return useQuery({
    queryKey: ["convite-do-link", token],
    queryFn: () => consultarConvite(token),
    retry: false,
    staleTime: Infinity,
  });
}

export function useCriarContaPeloConvite() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: criarContaPeloConvite,
    onSuccess: (eu) => cliente.setQueryData(CHAVES.eu, eu),
  });
}

export function useAceitarConvite() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: aceitarConvite,
    onSuccess: (eu) => cliente.setQueryData(CHAVES.eu, eu),
  });
}
