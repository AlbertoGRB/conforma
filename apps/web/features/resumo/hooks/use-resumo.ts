import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  buscarPreferenciaDoResumo,
  buscarResumoDeHoje,
  confirmarTelefoneDoResumo,
  descadastrarDoResumo,
  pedirCodigoDoResumo,
  salvarPreferenciaDoResumo,
} from "../api/resumo";
import { CHAVES_DO_RESUMO } from "../model/resumo";

export function useResumoDeHoje() {
  return useQuery({
    queryKey: CHAVES_DO_RESUMO.hoje,
    queryFn: ({ signal }) => buscarResumoDeHoje(signal),
    staleTime: 60_000,
  });
}

export function usePreferenciaDoResumo() {
  return useQuery({
    queryKey: CHAVES_DO_RESUMO.preferencias,
    queryFn: ({ signal }) => buscarPreferenciaDoResumo(signal),
  });
}

export function useSalvarPreferenciaDoResumo() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: salvarPreferenciaDoResumo,
    onSuccess: (salva) => cliente.setQueryData(CHAVES_DO_RESUMO.preferencias, salva),
  });
}

export const usePedirCodigoDoResumo = () => useMutation({ mutationFn: pedirCodigoDoResumo });

export function useConfirmarTelefoneDoResumo() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: confirmarTelefoneDoResumo,
    onSuccess: (salva) => cliente.setQueryData(CHAVES_DO_RESUMO.preferencias, salva),
  });
}

export const useDescadastrarDoResumo = () => useMutation({ mutationFn: descadastrarDoResumo });
