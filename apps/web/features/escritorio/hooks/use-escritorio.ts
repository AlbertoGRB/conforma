import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CHAVES } from "@/shared/lib/chaves-de-consulta";
import {
  atualizarEscritorio,
  buscarEscritorio,
  criarEscritorio,
  enviarLogo,
  registrarAceites,
} from "../api/escritorio";

export function useEscritorio() {
  return useQuery({
    queryKey: CHAVES.escritorio,
    queryFn: ({ signal }) => buscarEscritorio(signal),
  });
}

export function useCriarEscritorio() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: criarEscritorio,
    // O `eu` guarda "sem escritório"; sem recarregar, a guarda mandaria de volta às boas-vindas.
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES.eu }),
  });
}

function useMudarEscritorio<V>(funcao: (variaveis: V) => ReturnType<typeof atualizarEscritorio>) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: funcao,
    onSuccess: (escritorio) => {
      cliente.setQueryData(CHAVES.escritorio, escritorio);
      return cliente.invalidateQueries({ queryKey: CHAVES.eu });
    },
  });
}

export const useAtualizarEscritorio = () => useMudarEscritorio(atualizarEscritorio);
export const useEnviarLogo = () => useMudarEscritorio(enviarLogo);

export function useRegistrarAceites() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: registrarAceites,
    // O `eu` guarda os aceites pendentes; sem recarregar, a guarda mandaria de volta ao aceite.
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES.eu }),
  });
}
