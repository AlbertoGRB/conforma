import { CODIGOS_DE_PENDENCIA, SEVERIDADES } from "@/shared/contratos/v1-analise";
import { competenciaDaUrl, type FiltrosDeCausas } from "@/features/analise";
import type { CodigoDePendencia, Severidade } from "@conforma/dominio/analise";

export const ABAS = ["abertas", "resolvidas", "ignoradas", "a-conferir", "faltando"] as const;
export type Aba = (typeof ABAS)[number];
export const ROTULO_DA_ABA: Record<Aba, string> = {
  abertas: "Causas abertas",
  resolvidas: "Já resolvidas",
  ignoradas: "Ignoradas",
  "a-conferir": "Para conferir à mão",
  faltando: "Notas faltando",
};
export type Ordem = "severidade" | "valor" | "notas" | "recentes";
export const ROTULO_DA_ORDEM: Record<Ordem, string> = {
  severidade: "Gravidade",
  valor: "Valor em jogo",
  notas: "Mais notas",
  recentes: "Mais recentes",
};

export type FiltrosDaTela = {
  aba: Aba;
  modo: "causa" | "nota";
  severidade?: Severidade | undefined;
  codigo?: CodigoDePendencia | undefined;
  clienteId?: string | undefined;
  responsavel?: string | undefined;
  competencia?: string | undefined;
  simulado?: "sim" | "nao" | undefined;
  ordem: Ordem;
  pagina: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Parâmetro desconhecido é ignorado; valor inválido cai no padrão. Nada digitado entra aqui. */
export function filtrosDaUrl(p: URLSearchParams): FiltrosDaTela {
  const aba = p.get("aba") as Aba;
  const severidade = p.get("severidade");
  const codigo = p.get("codigo");
  const clienteId = p.get("clienteId");
  const responsavel = p.get("responsavel");
  const competencia = p.get("competencia");
  const simulado = p.get("simulado");
  const ordem = p.get("ordem") as Ordem;
  const pagina = Number(p.get("pagina"));
  return {
    aba: ABAS.includes(aba) ? aba : "abertas",
    modo: p.get("modo") === "nota" ? "nota" : "causa",
    severidade: (SEVERIDADES as readonly string[]).includes(severidade ?? "")
      ? (severidade as Severidade)
      : undefined,
    codigo: (CODIGOS_DE_PENDENCIA as readonly string[]).includes(codigo ?? "")
      ? (codigo as CodigoDePendencia)
      : undefined,
    clienteId: clienteId && UUID.test(clienteId) ? clienteId : undefined,
    responsavel:
      responsavel === "eu" || (responsavel && UUID.test(responsavel)) ? responsavel : undefined,
    competencia: competencia ? competenciaDaUrl(competencia, "") || undefined : undefined,
    simulado: simulado === "sim" || simulado === "nao" ? simulado : undefined,
    ordem: ["severidade", "valor", "notas", "recentes"].includes(ordem) ? ordem : "severidade",
    pagina: Number.isInteger(pagina) && pagina > 1 ? pagina : 1,
  };
}

export function filtrosParaUrl(f: FiltrosDaTela): string {
  const p = new URLSearchParams();
  if (f.aba !== "abertas") p.set("aba", f.aba);
  if (f.modo === "nota") p.set("modo", "nota");
  if (f.severidade) p.set("severidade", f.severidade);
  if (f.codigo) p.set("codigo", f.codigo);
  if (f.clienteId) p.set("clienteId", f.clienteId);
  if (f.responsavel) p.set("responsavel", f.responsavel);
  if (f.competencia) p.set("competencia", f.competencia);
  if (f.simulado) p.set("simulado", f.simulado);
  if (f.ordem !== "severidade") p.set("ordem", f.ordem);
  if (f.pagina > 1) p.set("pagina", String(f.pagina));
  return p.toString();
}

const SITUACAO_DA_ABA = {
  abertas: "aberta",
  resolvidas: "corrigida",
  ignoradas: "ignorada",
} as const;

export function filtrosDeCausas(f: FiltrosDaTela): FiltrosDeCausas {
  return {
    situacao: SITUACAO_DA_ABA[f.aba as keyof typeof SITUACAO_DA_ABA] ?? "aberta",
    severidade: f.severidade,
    codigo: f.codigo,
    clienteId: f.clienteId,
    responsavelId: f.responsavel,
    competencia: f.competencia,
    simulado: f.simulado,
    ordem: f.ordem,
    pagina: f.pagina,
    porPagina: 20,
  };
}

export const ROTULO_DO_MOTIVO_DE_IGNORAR = {
  nao_se_aplica: "Não se aplica a este cliente",
  risco_aceito: "O escritório aceita este risco",
  erro_do_conforma: "O Conforma errou nesta conferência",
  outro: "Outro motivo",
} as const;

export const ROTULO_DO_MOTIVO_DE_FALTANDO = {
  inutilizada: "Foi inutilizada",
  nao_emitida: "Nunca foi emitida",
  outro: "Outro motivo",
} as const;
