import { useQuery } from "@tanstack/react-query";
import { buscarClassificacoes } from "../api/classificacoes";

const CINCO_MINUTOS = 5 * 60_000;

/** Só consulta depois do envio do formulário (`busca` nula não faz nada). */
export function useClassificacoes(busca: string | null) {
  return useQuery({
    queryKey: ["ferramentas", "classificacoes", busca],
    queryFn: ({ signal }) => buscarClassificacoes(busca as string, signal),
    enabled: busca !== null,
    // As tabelas só mudam quando o motor muda de versão, uma vez por dia no máximo.
    staleTime: CINCO_MINUTOS,
  });
}
