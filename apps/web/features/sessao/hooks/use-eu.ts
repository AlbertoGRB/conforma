import { useQuery } from "@tanstack/react-query";
import { CHAVES } from "@/shared/lib/chaves-de-consulta";
import { buscarEu } from "../api/sessao";

/** Quem está logado. Quem usa fica dentro da GuardaDeSessao, que só libera a tela com sessão. */
export function useEu() {
  return useQuery({
    queryKey: CHAVES.eu,
    queryFn: ({ signal }) => buscarEu(signal),
    staleTime: 60_000,
    retry: false,
    meta: { tratarSemSessao: true },
  });
}
