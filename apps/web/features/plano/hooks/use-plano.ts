import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  assinarPlano,
  buscarPainelDoPlano,
  cancelarPlano,
  listarCobrancas,
  trocarDePlano,
} from "../api/plano";
import { CHAVES_DO_PLANO } from "../model/plano";

export function usePainelDoPlano() {
  return useQuery({
    queryKey: CHAVES_DO_PLANO.painel,
    queryFn: ({ signal }) => buscarPainelDoPlano(signal),
    staleTime: 60_000,
  });
}

/** As faturas são só do dono: quem não é dono nem pergunta. */
export function useCobrancas(pagina: number, ligado: boolean) {
  return useQuery({
    queryKey: CHAVES_DO_PLANO.cobrancas(pagina),
    queryFn: ({ signal }) => listarCobrancas(pagina, signal),
    enabled: ligado,
    placeholderData: keepPreviousData,
  });
}

function useMudancaDoPlano<Entrada, Saida>(funcao: (entrada: Entrada) => Promise<Saida>) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: funcao,
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES_DO_PLANO.todas }),
  });
}

export const useAssinar = () => useMudancaDoPlano(assinarPlano);
export const useTrocarDePlano = () => useMudancaDoPlano(trocarDePlano);
export const useCancelarPlano = () => useMudancaDoPlano(cancelarPlano);
