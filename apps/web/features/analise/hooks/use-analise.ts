import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import type { z } from "zod";
import type { Causa, ignorarEntrada, salvarSimplesEntrada } from "@/shared/contratos/v1-analise";
import { ErroDeApi } from "@/shared/lib/chamar-api";
import type { Paginacao } from "@/shared/contratos/v1";
import {
  buscarAnaliseDaNota,
  buscarCarteiraCompleta,
  buscarCatalogo,
  buscarCausa,
  buscarNotaPorChave,
  buscarPlacarDoCliente,
  buscarResumo,
  buscarSimples,
  corrigirCausa,
  corrigirPendencia,
  ignorarCausa,
  ignorarFaltando,
  ignorarPendencia,
  listarCausas,
  listarClientesDoResumo,
  listarFaltando,
  listarNotas,
  listarPendenciasDaCausa,
  reabrirCausa,
  reabrirPendencia,
  reanalisar,
  salvarSimples,
  TETO_DA_CARTEIRA,
} from "../api/analise";
import { CHAVES_DA_ANALISE } from "../model/chaves";
import type {
  FiltrosDeCausas,
  FiltrosDeClientesDoResumo,
  FiltrosDeFaltando,
  FiltrosDeNotas,
  FiltrosDePendenciasDaCausa,
  FiltrosDeResumo,
} from "../model/consultas";

const UM_MINUTO = 60_000;
const ESPERA_DA_CONFERENCIA = 15_000;

/* ---------- Leitura ---------- */

/** `acompanharConferencia`: refaz a cada 15 s enquanto houver nota esperando (para com a aba escondida). */
export function useResumo(
  f: FiltrosDeResumo,
  opcoes: { acompanharConferencia?: boolean; ligado?: boolean } = {},
) {
  return useQuery({
    enabled: opcoes.ligado ?? true,
    queryKey: CHAVES_DA_ANALISE.resumo(f),
    queryFn: ({ signal }) => buscarResumo(f, signal),
    staleTime: UM_MINUTO,
    refetchInterval: opcoes.acompanharConferencia
      ? (consulta) =>
          (consulta.state.data?.geral.semAnalise ?? 0) > 0 ? ESPERA_DA_CONFERENCIA : false
      : false,
  });
}

export function useClientesDoResumo(f: FiltrosDeClientesDoResumo) {
  return useQuery({
    queryKey: CHAVES_DA_ANALISE.clientesDoResumo(f),
    queryFn: ({ signal }) => listarClientesDoResumo(f, signal),
    staleTime: UM_MINUTO,
    placeholderData: keepPreviousData,
  });
}

/** Cadastro e placar juntos, com teto de 500 clientes (`truncada` avisa quando passa). */
export function useCarteiraCompleta(competencia?: string) {
  const consulta = useQuery({
    queryKey: CHAVES_DA_ANALISE.carteira(competencia),
    queryFn: ({ signal }) => buscarCarteiraCompleta(competencia, signal),
    staleTime: UM_MINUTO,
  });
  return {
    ...consulta,
    clientes: consulta.data?.clientes ?? [],
    truncada: consulta.data?.truncada ?? false,
    teto: TETO_DA_CARTEIRA,
  };
}

export function usePlacarDoCliente(clienteId: string, competencia?: string) {
  return useQuery({
    queryKey: CHAVES_DA_ANALISE.placar(clienteId, competencia),
    queryFn: ({ signal }) => buscarPlacarDoCliente(clienteId, competencia, signal),
    staleTime: UM_MINUTO,
  });
}

/** Uma chamada por competência: `resumo` da carteira ou `placarDoCliente`. */
export function useSerieDeConformidade(competencias: string[], clienteId?: string) {
  return useQueries({
    queries: competencias.map((competencia) =>
      clienteId
        ? {
            queryKey: CHAVES_DA_ANALISE.placar(clienteId, competencia),
            queryFn: ({ signal }: { signal: AbortSignal }) =>
              buscarPlacarDoCliente(clienteId, competencia, signal).then((r) => r.placar),
            staleTime: UM_MINUTO,
          }
        : {
            queryKey: CHAVES_DA_ANALISE.resumo({ competencia }),
            queryFn: ({ signal }: { signal: AbortSignal }) =>
              buscarResumo({ competencia }, signal).then((r) => r.geral),
            staleTime: UM_MINUTO,
          },
    ),
  });
}

export function useCausas(f: FiltrosDeCausas, ligado = true) {
  return useQuery({
    queryKey: CHAVES_DA_ANALISE.listaDeCausas(f),
    queryFn: ({ signal }) => listarCausas(f, signal),
    staleTime: UM_MINUTO,
    enabled: ligado,
    placeholderData: keepPreviousData,
  });
}

export function useCausa(id: string) {
  return useQuery({
    queryKey: CHAVES_DA_ANALISE.causa(id),
    queryFn: ({ signal }) => buscarCausa(id, signal),
  });
}

/** Mora sob ["analise"]: corrigir ou reabrir uma pendência da nota também refaz o placar e as causas. */
export function useAnaliseDaNota(id: string) {
  return useQuery({
    queryKey: CHAVES_DA_ANALISE.analiseDaNota(id),
    queryFn: ({ signal }) => buscarAnaliseDaNota(id, signal),
    retry: false,
  });
}

export function usePendenciasDaCausa(id: string, f: FiltrosDePendenciasDaCausa, ligado = true) {
  return useQuery({
    queryKey: CHAVES_DA_ANALISE.pendenciasDaCausa(id, f),
    queryFn: ({ signal }) => listarPendenciasDaCausa(id, f, signal),
    enabled: ligado,
    placeholderData: keepPreviousData,
  });
}

export function useNotas(f: FiltrosDeNotas, ligado = true) {
  return useQuery({
    queryKey: CHAVES_DA_ANALISE.notas(f),
    queryFn: ({ signal }) => listarNotas(f, signal),
    staleTime: UM_MINUTO,
    enabled: ligado,
    placeholderData: keepPreviousData,
  });
}

export function useFaltando(f: FiltrosDeFaltando, ligado = true) {
  return useQuery({
    queryKey: CHAVES_DA_ANALISE.faltando(f),
    queryFn: ({ signal }) => listarFaltando(f, signal),
    staleTime: UM_MINUTO,
    enabled: ligado,
    placeholderData: keepPreviousData,
  });
}

export function useCatalogo() {
  return useQuery({
    queryKey: CHAVES_DA_ANALISE.catalogo,
    queryFn: ({ signal }) => buscarCatalogo(signal),
    staleTime: 10 * UM_MINUTO,
  });
}

export function useSimplesDoCliente(clienteId: string) {
  return useQuery({
    queryKey: CHAVES_DA_ANALISE.simples(clienteId),
    queryFn: ({ signal }) => buscarSimples(clienteId, signal),
  });
}

/** Mutação, e não consulta: a chave de acesso não pode virar chave de cache. */
export function useBuscarNota() {
  return useMutation({
    mutationFn: ({ chave, sinal }: { chave: string; sinal?: AbortSignal }) =>
      buscarNotaPorChave(chave, sinal),
    gcTime: 0,
  });
}

/* ---------- Escrita ---------- */

export function useSalvarSimples(clienteId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (corpo: z.input<typeof salvarSimplesEntrada>) => salvarSimples(clienteId, corpo),
    onSuccess: (salvo) => {
      cliente.setQueryData(CHAVES_DA_ANALISE.simples(clienteId), salvo);
      return cliente.invalidateQueries({ queryKey: CHAVES_DA_ANALISE.todas });
    },
  });
}

export function useReanalisar() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: reanalisar,
    onSettled: () => cliente.invalidateQueries({ queryKey: CHAVES_DA_ANALISE.todas }),
  });
}

export function useIgnorarFaltando() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      motivo,
    }: {
      id: string;
      motivo: Parameters<typeof ignorarFaltando>[1]["motivo"];
    }) => ignorarFaltando(id, { motivo }),
    onSettled: () => cliente.invalidateQueries({ queryKey: CHAVES_DA_ANALISE.todas }),
  });
}

type ListaDeCausas = { dados: Causa[]; paginacao: Paginacao };
type Foto = [readonly unknown[], ListaDeCausas | undefined][];

function tirarDasListas(cliente: QueryClient, id: string): Foto {
  const foto = cliente.getQueriesData<ListaDeCausas>({ queryKey: CHAVES_DA_ANALISE.causas });
  for (const [chave, lista] of foto) {
    if (!lista?.dados?.some((c) => c.id === id)) continue;
    cliente.setQueryData<ListaDeCausas>(chave, {
      dados: lista.dados.filter((c) => c.id !== id),
      paginacao: { ...lista.paginacao, total: Math.max(0, lista.paginacao.total - 1) },
    });
  }
  return foto;
}

function ehJaBaixada(erro: unknown): boolean {
  return (
    erro instanceof ErroDeApi &&
    erro.codigo === "REGRA_DE_NEGOCIO" &&
    erro.detalhes.some((d) => d.codigo === "JA_BAIXADA")
  );
}

/**
 * Baixa de causa com atualização otimista: a causa sai da lista na hora; se o servidor recusar, volta.
 * `JA_BAIXADA` conta como sucesso silencioso (a lista é refeita no fim).
 */
function useBaixaDeCausa<Entrada extends { id: string }>(
  funcao: (entrada: Entrada) => Promise<{ alteradas: number }>,
) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: async (entrada: Entrada) => {
      try {
        return await funcao(entrada);
      } catch (erro) {
        if (ehJaBaixada(erro)) return { alteradas: 0 };
        throw erro;
      }
    },
    onMutate: async (entrada: Entrada, contexto) => {
      await contexto.client.cancelQueries({ queryKey: CHAVES_DA_ANALISE.causas });
      return { foto: tirarDasListas(cliente, entrada.id) };
    },
    onError: (_erro, _entrada, anterior) => {
      for (const [chave, lista] of anterior?.foto ?? []) cliente.setQueryData(chave, lista);
    },
    onSettled: () => cliente.invalidateQueries({ queryKey: CHAVES_DA_ANALISE.todas }),
  });
}

export const useCorrigirCausa = () =>
  useBaixaDeCausa(({ id }: { id: string }) => corrigirCausa(id));
export const useIgnorarCausa = () =>
  useBaixaDeCausa(
    ({ id, motivo }: { id: string; motivo: z.input<typeof ignorarEntrada>["motivo"] }) =>
      ignorarCausa(id, { motivo }),
  );
export const useReabrirCausa = () => useBaixaDeCausa(({ id }: { id: string }) => reabrirCausa(id));

/** Pendência solta: sem otimismo (a causa muda de contagem), só invalida no fim. */
function useBaixaDePendencia<Entrada>(
  funcao: (entrada: Entrada) => Promise<{ alteradas: number }>,
) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: async (entrada: Entrada) => {
      try {
        return await funcao(entrada);
      } catch (erro) {
        if (ehJaBaixada(erro)) return { alteradas: 0 };
        throw erro;
      }
    },
    onSettled: () => cliente.invalidateQueries({ queryKey: CHAVES_DA_ANALISE.todas }),
  });
}

export const useCorrigirPendencia = () =>
  useBaixaDePendencia(({ id }: { id: string }) => corrigirPendencia(id));
export const useIgnorarPendencia = () =>
  useBaixaDePendencia(
    ({ id, motivo }: { id: string; motivo: z.input<typeof ignorarEntrada>["motivo"] }) =>
      ignorarPendencia(id, { motivo }),
  );
export const useReabrirPendencia = () =>
  useBaixaDePendencia(({ id }: { id: string }) => reabrirPendencia(id));
