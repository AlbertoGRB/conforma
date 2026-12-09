import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import type { atualizarEntradaEntrada, trocarApelidoEntrada } from "@/shared/contratos/v1-entrada";
import { atualizarConfigEntrada, buscarConfigEntrada, trocarApelido } from "../api/entrada";
import { CHAVES_DA_ENTRADA } from "../model/entrada";

export function useConfigEntrada() {
  return useQuery({
    queryKey: CHAVES_DA_ENTRADA.config,
    queryFn: ({ signal }) => buscarConfigEntrada(signal),
  });
}

export function useAtualizarEntrada() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (corpo: z.input<typeof atualizarEntradaEntrada>) => atualizarConfigEntrada(corpo),
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES_DA_ENTRADA.config }),
  });
}

export function useTrocarApelido() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (corpo: z.input<typeof trocarApelidoEntrada>) => trocarApelido(corpo),
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVES_DA_ENTRADA.config }),
  });
}
