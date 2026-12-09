import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { MotivoQuarentena } from "@/shared/contratos/v1-entrada";
import { CHAVES } from "@/shared/lib/chaves-de-consulta";
import { descartarDaQuarentena, liberarDaQuarentena, listarQuarentena } from "../api/quarentena";
import { CHAVES_DA_QUARENTENA } from "../model/motivos";

export function useQuarentena(motivo: MotivoQuarentena | undefined, pagina: number) {
  return useQuery({
    queryKey: CHAVES_DA_QUARENTENA.lista(motivo, pagina),
    queryFn: ({ signal }) => listarQuarentena({ motivo, pagina }, signal),
    placeholderData: keepPreviousData,
  });
}

export function useLiberar() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: liberarDaQuarentena,
    onSuccess: (resultado) => {
      // Liberar nota de CNPJ novo cadastra o cliente, e a lista de clientes muda.
      if (resultado.clienteCriado) void cliente.invalidateQueries({ queryKey: CHAVES.clientes });
      return cliente.invalidateQueries({ queryKey: CHAVES_DA_QUARENTENA.todas });
    },
  });
}

export function useDescartar() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: descartarDaQuarentena,
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES_DA_QUARENTENA.todas }),
  });
}
