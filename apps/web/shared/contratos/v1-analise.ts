/**
 * Contrato congelado da api/v1 de análise de notas (spec 004).
 * Recusa por regra de negócio é 422 REGRA_DE_NEGOCIO com `detalhes: [{ campo, codigo }]`, e o código
 * vem de MOTIVOS_DE_REGRA_DA_ANALISE; conta suspensa devolve CONTA_SUSPENSA (008). Nota ou causa de
 * outro escritório devolve 404. Valores em reais saem como `Decimal` em texto ("1234.56") e datas em
 * ISO; a tela formata. Lista usa o envelope `RespostaLista<T>` do `v1.ts`.
 */
import { z } from "zod";
import type { Decimal, VersaoMotor } from "@conforma/dominio/motor";
import type {
  CodigoDePendencia,
  Conferencias,
  DadosDaPendencia,
  ItemComparado,
  MotivoNaoApurado,
  MotivoParaIgnorar,
  ResultadoDaAnalise,
  Severidade,
  SituacaoDaPendencia,
} from "@conforma/dominio/analise";
import {
  CODIGOS_DE_PENDENCIA,
  MOTIVOS_NAO_APURADO,
  MOTIVOS_PARA_IGNORAR,
  RESULTADOS_DA_ANALISE,
  SEVERIDADES,
  SITUACOES_DA_PENDENCIA,
} from "@conforma/dominio/analise";

// As listas fechadas moram no domínio (uma só fonte); a API as reexporta com os mesmos nomes.
export {
  CODIGOS_DE_PENDENCIA,
  MOTIVOS_NAO_APURADO,
  MOTIVOS_PARA_IGNORAR,
  RESULTADOS_DA_ANALISE,
  SEVERIDADES,
  SITUACOES_DA_PENDENCIA,
};
export const TIPOS_DE_NOTA_FALTANDO = ["numeracao", "cliente_sem_nota"] as const;
export const MOTIVOS_DE_NOTA_FALTANDO = ["inutilizada", "nao_emitida", "outro"] as const;
export const MOTIVOS_DE_REGRA_DA_ANALISE = [
  "JA_BAIXADA",
  "NADA_PARA_BAIXAR",
  "ESCOPO_GRANDE",
  "CLIENTE_INATIVO",
  "COMPETENCIA_FUTURA",
] as const;
export const TETO_DA_REANALISE = 5000;

export type MotivoDeRegraDaAnalise = (typeof MOTIVOS_DE_REGRA_DA_ANALISE)[number];

const pagina = z.coerce.number().int().min(1).default(1);
const porPagina = z.coerce.number().int().min(1).max(100).default(20);
const competencia = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const simNao = z.enum(["sim", "nao"]);
const percentual = z.string().regex(/^\d{1,3}(\.\d{1,6})?$/);

/* ---------- Entradas ---------- */

export const listarCausasConsulta = z.strictObject({
  situacao: z.enum(["aberta", "corrigida", "ignorada"]).default("aberta"),
  severidade: z.enum(SEVERIDADES).optional(),
  codigo: z.enum(CODIGOS_DE_PENDENCIA).optional(),
  clienteId: z.uuid().optional(),
  responsavelId: z.union([z.uuid(), z.literal("eu")]).optional(),
  competencia: competencia.optional(),
  simulado: simNao.optional(),
  ordem: z.enum(["severidade", "valor", "notas", "recentes"]).default("severidade"),
  pagina,
  porPagina,
});
export const listarPendenciasDaCausaConsulta = z.strictObject({
  situacao: z.enum(SITUACOES_DA_PENDENCIA).optional(),
  pagina,
  porPagina,
});
export const resumoConsulta = z.strictObject({
  competencia: competencia.optional(),
  responsavelId: z.union([z.uuid(), z.literal("eu")]).optional(),
});
export const clientesDoResumoConsulta = z.strictObject({
  competencia: competencia.optional(),
  responsavelId: z.union([z.uuid(), z.literal("eu")]).optional(),
  ordem: z.enum(["conformidade", "abertas", "valor", "nome"]).default("abertas"),
  pagina,
  porPagina,
});
export const placarDoClienteConsulta = z.strictObject({ competencia: competencia.optional() });
export const listarNotasConsulta = z.strictObject({
  clienteId: z.uuid().optional(),
  competencia: competencia.optional(),
  resultado: z.enum([...RESULTADOS_DA_ANALISE, "sem_analise"]).optional(),
  motivo: z.enum(MOTIVOS_NAO_APURADO).optional(),
  modelo: z.enum(["nfe", "nfce", "nfse"]).optional(),
  numero: z
    .string()
    .regex(/^\d{1,9}$/)
    .optional(),
  comPendenciaAberta: simNao.optional(),
  pagina,
  porPagina,
});
/** A chave inteira nunca vai em query string: ela cairia em log de proxy. */
export const buscarNotaEntrada = z.strictObject({ chave: z.string().regex(/^(\d{44}|\d{50})$/) });
export const semCorpo = z.strictObject({});
export const ignorarEntrada = z.strictObject({ motivo: z.enum(MOTIVOS_PARA_IGNORAR) });
export const listarFaltandoConsulta = z.strictObject({
  tipo: z.enum(TIPOS_DE_NOTA_FALTANDO).optional(),
  clienteId: z.uuid().optional(),
  situacao: z.enum(["aberta", "chegou", "ignorada"]).default("aberta"),
  pagina,
  porPagina,
});
export const ignorarFaltandoEntrada = z.strictObject({ motivo: z.enum(MOTIVOS_DE_NOTA_FALTANDO) });
export const salvarSimplesEntrada = z.strictObject({
  cAtivSN: z
    .string()
    .regex(/^\d{2}$/)
    .nullable(),
  aliquotas: z
    .array(z.strictObject({ competencia, pIBS: percentual, pCBS: percentual }))
    .max(36)
    .default([]),
});
export const reanalisarEntrada = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("nota"), notaId: z.uuid() }),
  z.strictObject({
    tipo: z.literal("cliente"),
    clienteId: z.uuid(),
    competencia: competencia.optional(),
  }),
]);

/* ---------- Respostas ---------- */

export type Descricao = {
  titulo: string;
  oQueEstaErrado: string;
  impacto: string;
  orientacao: string;
};

export type Pendencia = {
  id: string;
  causaId: string;
  notaId: string;
  clienteId: string;
  /** Sem chave de acesso nem dado de pessoa. */
  nota: {
    id: string;
    numero: string;
    modelo: "nfe" | "nfce" | "nfse";
    serie: string | null;
    emitidaEm: string;
  };
  codigo: CodigoDePendencia;
  severidade: Severidade;
  /** null = a nota inteira. */
  item: number | null;
  campo: string | null;
  situacao: SituacaoDaPendencia;
  motivoParaIgnorar: MotivoParaIgnorar | null;
  simulado: boolean;
  declarado: Decimal | null;
  motor: Decimal | null;
  unidade: "reais" | "percentual" | null;
  /** Reais, "1234.56". */
  impacto: Decimal | null;
  impacto2027: Decimal | null;
  /** Os marcadores da 006 vêm daqui. */
  dados: DadosDaPendencia;
  /** Já em pt-BR, para a tela. */
  descricao: Descricao;
  detectadaEm: string;
  baixadaEm: string | null;
  baixadaPor: string | null;
};

export type Causa = {
  id: string;
  clienteId: string;
  clienteNome: string;
  codigo: CodigoDePendencia;
  severidade: Severidade;
  simulado: boolean;
  situacao: SituacaoDaPendencia;
  motivoParaIgnorar: MotivoParaIgnorar | null;
  /** Da pendência mais recente da causa. */
  exemplo: Descricao;
  notasAbertas: number;
  notasTotal: number;
  pendenciasAbertas: number;
  pendenciasTotal: number;
  valorEmJogo: Decimal | null;
  valorEmJogo2027: Decimal | null;
  /** yyyy-MM-dd */
  primeiraEmissao: string;
  ultimaEmissao: string;
  baixadaEm: string | null;
  baixadaPor: string | null;
};

export type Placar = {
  competencia: string | null;
  notasConferidas: number;
  conformes: number;
  comProblema: number;
  /** 9730 = 97,30%; null quando não há nota conferida. */
  conformidadeBp: number | null;
  abertas: number;
  corrigidas: number;
  ignoradas: number;
  porSeveridade: Record<Severidade, { apontadas: number; abertas: number }>;
  causasAbertas: number;
  naoApuradas: number;
  simuladas: number;
  foraDaReforma: number;
  semAnalise: number;
  notasFaltando: number;
  valorEmJogo: Decimal;
  valorEmJogo2027: Decimal | null;
  /** CBS + IBS destacados nas notas conferidas da competência. */
  valorConferido: Decimal;
  avaliacao: { corrigidas: number; ignoradasPorDiscordancia: number; abertas: number };
};
export type ResumoDaCarteira = { competencia: string | null; geral: Placar };
export type ResumoDoCliente = {
  clienteId: string;
  clienteNome: string;
  responsavelId: string | null;
  placar: Placar;
  /** Versões usadas nas análises da competência. */
  versoesDoMotor: VersaoMotor[];
};

export type NotaAnalisada = {
  id: string;
  clienteId: string;
  clienteNome: string;
  modelo: "nfe" | "nfce" | "nfse";
  numero: string;
  serie: string | null;
  chaveMascarada: string;
  emitidaEm: string;
  competencia: string;
  valorTotal: Decimal;
  resultado: ResultadoDaAnalise | "sem_analise";
  motivosNaoApurado: MotivoNaoApurado[];
  simulado: boolean;
  pendenciasAbertas: number;
  piorSeveridade: Severidade | null;
};
export type NaoApuradoDaNota = {
  item: number | null;
  motivo: MotivoNaoApurado;
  codigoDoMotor: string | null;
  descricao: string;
};
export type AnaliseDaNota = {
  nota: NotaAnalisada & {
    xmlDisponivel: boolean;
    situacao: "lida" | "cancelada" | "fora_da_reforma" | "recebida";
  };
  espera: "na_fila" | "cliente_pausado" | "conta_sem_acesso" | "nao_analisavel" | null;
  analise: {
    id: string;
    resultado: ResultadoDaAnalise;
    simulado: boolean;
    criadaEm: string;
    versaoRegras: string;
    versaoDoLeitor: string;
    motor: { regimeRegular: VersaoMotor | null; simplesNacional: VersaoMotor | null };
    conferencias: Conferencias;
    primeiraConclusiva: "conforme" | "com_pendencia" | null;
  } | null;
  /** Nota × motor, e a memória de cálculo. */
  itens: ItemComparado[];
  totais: {
    declarado: { vBC: Decimal | null; vIBS: Decimal | null; vCBS: Decimal | null };
    motor: { vBC: Decimal | null; vIBS: Decimal | null; vCBS: Decimal | null } | null;
  };
  pendencias: Pendencia[];
  naoApurado: NaoApuradoDaNota[];
  /** Até 10. */
  historico: {
    analiseId: string;
    criadaEm: string;
    resultado: ResultadoDaAnalise;
    motorApp: string | null;
  }[];
};
export type NotaFaltando = {
  id: string;
  clienteId: string;
  clienteNome: string;
  tipo: "numeracao" | "cliente_sem_nota";
  modelo: "nfe" | "nfce" | null;
  serie: string | null;
  competencia: string | null;
  /** Texto: o número pode passar de 2^53. */
  numeroDe: string | null;
  numeroAte: string | null;
  situacao: "aberta" | "chegou" | "ignorada";
  motivo: "inutilizada" | "nao_emitida" | "outro" | null;
};
export type SimplesDoCliente = {
  clienteId: string;
  cAtivSN: string | null;
  aliquotas: { competencia: string; pIBS: string; pCBS: string }[];
};
export type ResultadoDaBaixa = { alteradas: number };
export type ReanaliseEnfileirada = { enfileiradas: number };
export type ItemDoCatalogo = {
  codigo: CodigoDePendencia;
  titulo: string;
  severidade: Severidade;
  campos: string[];
};
export type AtividadeSimples = { cAtivSN: string; nome: string };
export type ItemDosMotivos = { motivo: MotivoNaoApurado; titulo: string; oQueFazer: string };
export type CatalogoDaAnalise = {
  pendencias: ItemDoCatalogo[];
  motivos: ItemDosMotivos[];
  atividadesSimples: AtividadeSimples[];
  versaoRegras: string;
};

/* ---------- Rotas ---------- */

export const ROTAS_V1_ANALISE = {
  /** GET → CatalogoDaAnalise */
  catalogo: "/api/v1/analise/catalogo",
  /** GET resumoConsulta → ResumoDaCarteira */
  resumo: "/api/v1/analise/resumo",
  /** GET clientesDoResumoConsulta → lista de ResumoDoCliente */
  clientes: "/api/v1/analise/clientes",
  /** GET placarDoClienteConsulta → ResumoDoCliente (a 007 lê por aqui) */
  placarDoCliente: (id: string) => `/api/v1/clientes/${id}/placar`,
  /** GET listarCausasConsulta → lista de Causa */
  causas: "/api/v1/causas",
  /** GET → Causa */
  causa: (id: string) => `/api/v1/causas/${id}`,
  /** GET listarPendenciasDaCausaConsulta → lista de Pendencia */
  pendenciasDaCausa: (id: string) => `/api/v1/causas/${id}/pendencias`,
  /** POST semCorpo → 200 ResultadoDaBaixa */
  corrigirCausa: (id: string) => `/api/v1/causas/${id}/corrigir`,
  /** POST ignorarEntrada → 200 ResultadoDaBaixa */
  ignorarCausa: (id: string) => `/api/v1/causas/${id}/ignorar`,
  /** POST semCorpo → 200 ResultadoDaBaixa */
  reabrirCausa: (id: string) => `/api/v1/causas/${id}/reabrir`,
  /** POST semCorpo → 200 ResultadoDaBaixa */
  corrigirPendencia: (id: string) => `/api/v1/pendencias/${id}/corrigir`,
  /** POST ignorarEntrada → 200 ResultadoDaBaixa */
  ignorarPendencia: (id: string) => `/api/v1/pendencias/${id}/ignorar`,
  /** POST semCorpo → 200 ResultadoDaBaixa */
  reabrirPendencia: (id: string) => `/api/v1/pendencias/${id}/reabrir`,
  /** GET listarNotasConsulta → lista de NotaAnalisada */
  notas: "/api/v1/notas",
  /** POST buscarNotaEntrada → NotaAnalisada | null */
  buscarNota: "/api/v1/notas/buscar",
  /** GET → AnaliseDaNota (a 006 lê por aqui) */
  analiseDaNota: (id: string) => `/api/v1/notas/${id}/analise`,
  /** GET listarFaltandoConsulta → lista de NotaFaltando */
  faltando: "/api/v1/analise/faltando",
  /** POST ignorarFaltandoEntrada → 200 NotaFaltando */
  ignorarFaltando: (id: string) => `/api/v1/analise/faltando/${id}/ignorar`,
  /** POST reanalisarEntrada → 202 ReanaliseEnfileirada */
  reanalisar: "/api/v1/analise/reanalisar",
  /**
   * GET → SimplesDoCliente · PUT salvarSimplesEntrada → SimplesDoCliente (substitui a lista inteira de
   * alíquotas: o que não vier é apagado)
   */
  simplesDoCliente: (id: string) => `/api/v1/clientes/${id}/simples`,
} as const;
