import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { buscarLote, listarLotes } from "../api/lotes";
import { CHAVES_DOS_LOTES, loteEncerrado } from "../model/lote";

const INTERVALO_DA_CONSULTA_EM_MS = 2000;

export function useLotes(pagina: number) {
  return useQuery({
    queryKey: CHAVES_DOS_LOTES.lista(pagina),
    queryFn: ({ signal }) => listarLotes(pagina, signal),
    placeholderData: keepPreviousData,
  });
}

/** Pergunta de novo a cada 2 s até o lote concluir ou falhar. */
export function useLote(id: string | null) {
  return useQuery({
    queryKey: CHAVES_DOS_LOTES.um(id ?? ""),
    queryFn: ({ signal }) => buscarLote(id!, signal),
    enabled: id !== null,
    refetchInterval: (consulta) => {
      const situacao = consulta.state.data?.situacao;
      return situacao && loteEncerrado(situacao) ? false : INTERVALO_DA_CONSULTA_EM_MS;
    },
  });
}
