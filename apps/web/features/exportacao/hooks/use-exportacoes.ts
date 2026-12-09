import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { buscarArquivoDaExportacao, listarExportacoes, pedirExportacao } from "../api/exportacoes";

export const CHAVES_DA_EXPORTACAO = { lista: ["exportacoes"] as const };

/** Enquanto há pedido na fila ou sendo gerado, pergunta de novo a cada `intervaloMs`. */
export function useExportacoes(intervaloMs = 3000) {
  return useQuery({
    queryKey: CHAVES_DA_EXPORTACAO.lista,
    queryFn: ({ signal }) => listarExportacoes(signal),
    refetchInterval: (consulta) =>
      consulta.state.data?.some((e) => e.situacao === "na_fila" || e.situacao === "gerando")
        ? intervaloMs
        : false,
  });
}

export function usePedirExportacao() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: pedirExportacao,
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES_DA_EXPORTACAO.lista }),
  });
}

export function useBaixarExportacao() {
  return useMutation({ mutationFn: buscarArquivoDaExportacao });
}
