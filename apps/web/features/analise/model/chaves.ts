import type {
  FiltrosDeCausas,
  FiltrosDeFaltando,
  FiltrosDeNotas,
  FiltrosDePendenciasDaCausa,
  FiltrosDeResumo,
} from "./consultas";

/** Toda consulta da análise mora sob ["analise"]; invalidar essa raiz refaz tudo. */
export const CHAVES_DA_ANALISE = {
  todas: ["analise"] as const,
  catalogo: ["analise", "catalogo"] as const,
  resumo: (f: FiltrosDeResumo) => ["analise", "resumo", f] as const,
  clientesDoResumo: (f: object) => ["analise", "clientes-do-resumo", f] as const,
  carteira: (competencia: string | undefined) =>
    ["analise", "carteira", competencia ?? ""] as const,
  placar: (clienteId: string, competencia: string | undefined) =>
    ["analise", "placar", clienteId, competencia ?? ""] as const,
  causas: ["analise", "causas"] as const,
  listaDeCausas: (f: FiltrosDeCausas) => ["analise", "causas", f] as const,
  causa: (id: string) => ["analise", "causa", id] as const,
  analiseDaNota: (id: string) => ["analise", "nota", id] as const,
  pendenciasDaCausa: (id: string, f: FiltrosDePendenciasDaCausa) =>
    ["analise", "pendencias-da-causa", id, f] as const,
  notas: (f: FiltrosDeNotas) => ["analise", "notas", f] as const,
  faltando: (f: FiltrosDeFaltando) => ["analise", "faltando", f] as const,
  simples: (clienteId: string) => ["analise", "simples", clienteId] as const,
};
