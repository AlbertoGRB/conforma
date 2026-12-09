import { useQuery } from "@tanstack/react-query";
import { consultarCnpj } from "../api/consultar-cnpj";

/** `cnpj` já normalizado e com dígito conferido; `null` não consulta. */
export function useConsultaCnpj(cnpj: string | null) {
  return useQuery({
    queryKey: ["cnpj", cnpj],
    queryFn: ({ signal }) => consultarCnpj(cnpj!, signal),
    enabled: cnpj !== null,
    retry: false,
    staleTime: 5 * 60_000,
  });
}
