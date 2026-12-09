/**
 * Contrato congelado da api/v1 do relatório do cliente (spec 007).
 * Recusa por regra de negócio é 422 REGRA_DE_NEGOCIO com `detalhes: [{ campo, codigo }]` de
 * MOTIVOS_DE_REGRA_DO_RELATORIO; `ANALISE_EM_ANDAMENTO` leva a contagem em `detalhes`. Conta suspensa
 * devolve CONTA_SUSPENSA (008). Relatório ou cliente de outro escritório devolve 404.
 * Valores em reais saem como `Decimal` em texto; datas em ISO.
 */
import { z } from "zod";
import type {
  AvisoDoRelatorio,
  DadosDoRelatorio,
  Linguagem,
  OrigemDoRecado,
  SecaoDoRelatorio,
} from "@conforma/dominio/relatorio";

export const LINGUAGENS = ["dono", "fiscal"] as const;
export const SECOES_DO_RELATORIO = [
  "resumo",
  "valor_em_jogo",
  "pendencias",
  "anexo_de_notas",
] as const;
export const SITUACOES_DO_RELATORIO = [
  "rascunho",
  "na_fila",
  "gerando",
  "pronto",
  "falhou",
] as const;
export const MOTIVOS_DE_FALHA_DO_RELATORIO = [
  "conta_sem_acesso",
  "erro_ao_montar",
  "pdf_grande_demais",
  "armazenamento",
  "tempo_esgotado",
] as const;
export const MOTIVOS_DE_REGRA_DO_RELATORIO = [
  "SEM_NOTAS_CONFERIDAS",
  "ANALISE_EM_ANDAMENTO",
  "COMPETENCIA_FUTURA",
  "CLIENTE_INATIVO",
  "RASCUNHO_VENCIDO",
  "RECADO_COM_DADO_PESSOAL",
  "SITUACAO_INVALIDA",
] as const;

export type SituacaoDoRelatorio = (typeof SITUACOES_DO_RELATORIO)[number];
export type MotivoDeFalhaDoRelatorio = (typeof MOTIVOS_DE_FALHA_DO_RELATORIO)[number];
export type MotivoDeRegraDoRelatorio = (typeof MOTIVOS_DE_REGRA_DO_RELATORIO)[number];

const competencia = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

/* ---------- Entradas ---------- */

export const criarRelatorioEntrada = z.strictObject({
  clienteId: z.uuid(),
  competencia,
  linguagem: z.enum(LINGUAGENS).default("dono"),
  secoes: z
    .array(z.enum(SECOES_DO_RELATORIO))
    .min(1)
    .max(4)
    .default(["resumo", "valor_em_jogo", "pendencias"])
    .refine((s) => s.includes("resumo") && new Set(s).size === s.length),
});
/** "" remove o recado. */
export const editarRelatorioEntrada = z.strictObject({ recado: z.string().max(1200) });
export const gerarRelatorioEntrada = z.strictObject({ recadoRevisado: z.literal(true) });
export const listarRelatoriosConsulta = z.strictObject({
  clienteId: z.uuid().optional(),
  competencia: competencia.optional(),
  situacao: z.enum(SITUACOES_DO_RELATORIO).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(1).max(50).default(20),
});

/* ---------- Respostas ---------- */

export type RelatorioResumo = {
  id: string;
  clienteId: string;
  /** Nulo quando o nome é ocultado. */
  clienteNome: string | null;
  competencia: string;
  linguagem: Linguagem;
  secoes: SecaoDoRelatorio[];
  situacao: SituacaoDoRelatorio;
  motivoFalha: MotivoDeFalhaDoRelatorio | null;
  recadoOrigem: OrigemDoRecado | null;
  tamanhoBytes: number | null;
  paginas: number | null;
  criadoEm: string;
  geradoEm: string | null;
  /** Rascunho: criadoEm + 24 h; gerado: geradoEm + 12 meses. */
  venceEm: string;
};
export type RelatorioDetalhe = RelatorioResumo & {
  dados: DadosDoRelatorio;
  recado: string | null;
  avisos: AvisoDoRelatorio[];
};
export type UrlDoRelatorio = { url: string; expiraEm: string; nomeDoArquivo: string };

/* ---------- Rotas ---------- */

export const ROTAS_V1_RELATORIO = {
  /** GET listarRelatoriosConsulta → lista de RelatorioResumo · POST criarRelatorioEntrada → 201 RelatorioDetalhe (200 se já existia) */
  relatorios: "/api/v1/relatorios",
  /** GET → RelatorioDetalhe · PATCH editarRelatorioEntrada → RelatorioDetalhe · DELETE → 200 { apagado: true } */
  relatorio: (id: string) => `/api/v1/relatorios/${id}`,
  /** POST gerarRelatorioEntrada → 202 RelatorioResumo */
  gerar: (id: string) => `/api/v1/relatorios/${id}/gerar`,
  /** GET → UrlDoRelatorio */
  pdf: (id: string) => `/api/v1/relatorios/${id}/pdf`,
} as const;
