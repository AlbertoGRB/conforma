import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import type { atualizarIaEntrada } from "@/shared/contratos/v1-ia";
import { atualizarConfigIa, buscarConfigIa } from "../api/ia";
import { CHAVES_DA_IA } from "../model/uso";

export function useConfigIa() {
  return useQuery({
    queryKey: CHAVES_DA_IA.config,
    queryFn: ({ signal }) => buscarConfigIa(signal),
  });
}

export function useAtualizarConfigIa() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (corpo: z.input<typeof atualizarIaEntrada>) => atualizarConfigIa(corpo),
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES_DA_IA.config }),
  });
}
