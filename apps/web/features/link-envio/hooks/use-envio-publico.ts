import { useMutation, useQuery } from "@tanstack/react-query";
import { ErroDeApi } from "@/shared/lib/chamar-api";
import { buscarPaginaDeEnvio, enviarPeloLink } from "../api/envio-publico";

export function usePaginaDeEnvio(token: string) {
  return useQuery({
    queryKey: ["envio-publico", token],
    queryFn: ({ signal }) => buscarPaginaDeEnvio(token, signal),
    // Link vencido ou inexistente não melhora tentando de novo; só falha de rede merece nova chance.
    retry: (tentativas, erro) =>
      erro instanceof ErroDeApi && erro.codigo === "REDE" && tentativas < 2,
    refetchOnWindowFocus: false,
  });
}

export function useEnviarPeloLink(token: string) {
  return useMutation({
    mutationFn: (dados: { tokenTurnstile: string; arquivos: File[] }) =>
      enviarPeloLink(token, dados.tokenTurnstile, dados.arquivos),
  });
}
