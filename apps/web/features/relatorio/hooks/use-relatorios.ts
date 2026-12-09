import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { RelatorioDetalhe } from "@/shared/contratos/v1-relatorio";
import {
  apagarRelatorio,
  buscarRelatorio,
  buscarUrlDoPdf,
  criarRelatorio,
  editarRecado,
  gerarRelatorio,
  listarRelatorios,
} from "../api/relatorios";

export const CHAVES_DO_RELATORIO = {
  todos: ["relatorios"] as const,
  lista: (pagina: number) => ["relatorios", "lista", pagina] as const,
  detalhe: (id: string) => ["relatorios", "detalhe", id] as const,
};

const SO_AS_LISTAS = ["relatorios", "lista"] as const;

export function useRelatorios(pagina: number) {
  return useQuery({
    queryKey: CHAVES_DO_RELATORIO.lista(pagina),
    queryFn: ({ signal }) => listarRelatorios(pagina, signal),
    placeholderData: keepPreviousData,
  });
}

/** Enquanto o PDF está na fila ou sendo gerado, pergunta de novo a cada `intervaloMs`. */
export function useRelatorio(id: string | null, intervaloMs = 3000) {
  return useQuery({
    queryKey: CHAVES_DO_RELATORIO.detalhe(id ?? ""),
    queryFn: ({ signal }) => buscarRelatorio(id!, signal),
    enabled: id !== null,
    refetchInterval: (consulta) => {
      const situacao = consulta.state.data?.situacao;
      return situacao === "na_fila" || situacao === "gerando" ? intervaloMs : false;
    },
  });
}

export function useCriarRelatorio() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: criarRelatorio,
    onSuccess: ({ relatorio }) => {
      cliente.setQueryData(CHAVES_DO_RELATORIO.detalhe(relatorio.id), relatorio);
      return cliente.invalidateQueries({ queryKey: SO_AS_LISTAS });
    },
  });
}

export function useEditarRecado(id: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (recado: string) => editarRecado(id, recado),
    onSuccess: (atualizado) => {
      cliente.setQueryData<RelatorioDetalhe>(CHAVES_DO_RELATORIO.detalhe(id), atualizado);
      return cliente.invalidateQueries({ queryKey: SO_AS_LISTAS });
    },
  });
}

export function useGerarRelatorio(id: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: () => gerarRelatorio(id),
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES_DO_RELATORIO.todos }),
  });
}

export function useBaixarPdf() {
  return useMutation({ mutationFn: buscarUrlDoPdf });
}

export function useApagarRelatorio() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: apagarRelatorio,
    onSuccess: (_, id) => {
      cliente.removeQueries({ queryKey: CHAVES_DO_RELATORIO.detalhe(id) });
      return cliente.invalidateQueries({ queryKey: CHAVES_DO_RELATORIO.todos });
    },
  });
}
