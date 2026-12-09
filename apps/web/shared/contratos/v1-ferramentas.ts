/** Contrato congelado da api/v1 das ferramentas grátis (spec 009): consulta de classificação, sem sessão. */
import { z } from "zod";

/* ---------- Entrada ---------- */

export const TAMANHO_MAXIMO_DA_BUSCA = 80;

/** `?busca=`: cClassTrib, CST, NCM, NBS ou uma palavra da descrição. Menos de 2 caracteres é recusado. */
export const buscarClassificacoesConsulta = z.strictObject({
  busca: z.string().trim().min(2).max(TAMANHO_MAXIMO_DA_BUSCA),
});

/* ---------- Respostas ---------- */

const versaoDasTabelas = z.strictObject({
  versaoApp: z.string(),
  versaoDb: z.string(),
  dataVersaoDb: z.string(),
  /** A data pela qual as tabelas foram pedidas ao motor. */
  dataReferencia: z.string(),
  copiadaEm: z.string(),
});

const classificacaoEncontrada = z.strictObject({
  codigo: z.string(),
  cst: z.string(),
  cstDescricao: z.string(),
  descricao: z.string(),
  tipoAliquota: z.string(),
  nomenclatura: z.string(),
  tratamento: z.string(),
  reducaoCbs: z.number(),
  reducaoIbsUf: z.number(),
  reducaoIbsMun: z.number(),
  /** Siglas dos documentos fiscais em que vale. */
  documentos: z.array(z.string()),
  /** Última atualização da classificação no motor; o motor não publica fim de vigência. */
  atualizadaEm: z.string().nullable(),
  fundamentacao: z.array(
    z.strictObject({ texto: z.string(), textoCurto: z.string(), referencia: z.string() }),
  ),
  /** Vale para qualquer NBS. */
  todasNbs: z.boolean(),
});

export const respostaDaBuscaEsquema = z.strictObject({
  /** Nula antes da primeira cópia das tabelas. */
  versao: versaoDasTabelas.nullable(),
  classificacoes: z.array(classificacaoEncontrada),
  ncms: z.array(z.strictObject({ ncm: z.string(), descricao: z.string() })),
  nbs: z.array(z.strictObject({ nbs: z.string(), descricao: z.string() })),
  /** Havia mais classificações do que o teto de 50. */
  cortou: z.boolean(),
});

export type VersaoDasTabelas = z.infer<typeof versaoDasTabelas>;
export type ClassificacaoEncontrada = z.infer<typeof classificacaoEncontrada>;
export type RespostaDaBusca = z.infer<typeof respostaDaBuscaEsquema>;

/* ---------- Rotas ---------- */

export const ROTAS_V1_FERRAMENTAS = {
  classificacoes: "/api/v1/publico/classificacoes", // GET ?busca= → RespostaDaBusca
} as const;
