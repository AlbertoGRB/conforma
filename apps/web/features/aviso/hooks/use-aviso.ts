import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCausas } from "@/features/analise";
import type { Aviso } from "@/shared/contratos/v1-aviso";
import {
  buscarAviso,
  buscarCliente,
  buscarWhatsapp,
  enviarAviso,
  listarContatos,
  pedirRascunho,
} from "../api/aviso";
import { SITUACOES_EM_ANDAMENTO } from "../model/frases";

export const CHAVES_DO_AVISO = {
  todos: ["avisos"] as const,
  um: (id: string) => ["avisos", id] as const,
  cliente: (id: string) => ["avisos", "cliente", id] as const,
  contatos: (id: string) => ["avisos", "contatos", id] as const,
  whatsapp: ["avisos", "whatsapp"] as const,
};

export function useDadosDoAviso(clienteId: string) {
  const cliente = useQuery({
    queryKey: CHAVES_DO_AVISO.cliente(clienteId),
    queryFn: ({ signal }) => buscarCliente(clienteId, signal),
    retry: false,
  });
  const contatos = useQuery({
    queryKey: CHAVES_DO_AVISO.contatos(clienteId),
    queryFn: ({ signal }) => listarContatos(clienteId, signal),
    retry: false,
  });
  const causas = useCausas({ clienteId, situacao: "aberta", porPagina: 100 });
  const whatsapp = useQuery({
    queryKey: CHAVES_DO_AVISO.whatsapp,
    queryFn: ({ signal }) => buscarWhatsapp(signal),
    retry: false,
  });
  return { cliente, contatos, causas, whatsapp };
}

export function usePedirRascunho() {
  return useMutation({ mutationFn: pedirRascunho });
}

export function useEnviarAviso() {
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: ({ corpo, chave }: { corpo: Parameters<typeof enviarAviso>[0]; chave: string }) =>
      enviarAviso(corpo, chave),
    // A 005 lê "cliente avisado" pela lista de avisos: ela precisa ver este.
    onSuccess: () => consultas.invalidateQueries({ queryKey: CHAVES_DO_AVISO.todos }),
  });
}

/** Acompanha o aviso até a situação final, perguntando de 5 em 5 segundos. */
export function useAcompanharAviso(inicial: Aviso) {
  return useQuery({
    queryKey: CHAVES_DO_AVISO.um(inicial.id),
    queryFn: ({ signal }) => buscarAviso(inicial.id, signal),
    initialData: { ...inicial, texto: null },
    refetchInterval: (consulta) =>
      SITUACOES_EM_ANDAMENTO.includes(consulta.state.data?.situacao ?? "pedido") ? 5000 : false,
  });
}
