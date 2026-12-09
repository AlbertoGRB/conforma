/**
 * Contrato congelado da api/v1 de planos e cobrança (spec 008).
 * Recusa por regra de negócio é 422 REGRA_DE_NEGOCIO com `detalhes: [{ campo, codigo }]`, e o código
 * vem de MOTIVOS_DE_REGRA_DO_PLANO.
 */
import { z } from "zod";

export const CODIGOS_PLANO = ["essencial", "escritorio", "carteira"] as const;
export const SITUACOES_CONTA = ["teste", "ativa", "atrasada", "suspensa", "cancelada"] as const;
export const SITUACOES_COBRANCA = [
  "pendente",
  "paga",
  "vencida",
  "estornada",
  "cancelada",
] as const;
export const MOTIVOS_DE_REGRA_DO_PLANO = [
  "LIMITE_DO_PLANO",
  "CONTA_SUSPENSA",
  /** Assinar ou trocar para um plano que ainda está sem preço. */
  "PRECO_EM_DEFINICAO",
  /** Assinar de novo com a assinatura já ativa e sem fatura aberta. */
  "ASSINATURA_ATIVA",
] as const;
export const PLANO_RECOMENDADO = "escritorio" satisfies (typeof CODIGOS_PLANO)[number];
export const DIAS_DE_TESTE = 14;
export const DIAS_DE_TOLERANCIA_DO_ATRASO = 7;

/** Cabeçalho que o Asaas manda no webhook, conferido em tempo constante. */
export const CABECALHO_TOKEN_ASAAS = "asaas-access-token";

export type CodigoPlano = (typeof CODIGOS_PLANO)[number];
export type SituacaoConta = (typeof SITUACOES_CONTA)[number];
export type SituacaoCobranca = (typeof SITUACOES_COBRANCA)[number];
export type MotivoDeRegraDoPlano = (typeof MOTIVOS_DE_REGRA_DO_PLANO)[number];

const plano = z.enum(CODIGOS_PLANO);

/* ---------- Entradas ---------- */

export const assinarEntrada = z.strictObject({ plano });
export const trocarPlanoEntrada = z.strictObject({ plano });
export const cancelarEntrada = z.strictObject({ motivo: z.string().trim().max(500).optional() });
export const listarCobrancasConsulta = z.strictObject({
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(1).max(100).default(20),
});

/* ---------- Respostas ---------- */

export type Plano = {
  codigo: CodigoPlano;
  nome: string;
  limiteCnpjs: number;
  /** null = pessoas ilimitadas. */
  limitePessoas: number | null;
  /** null = "preço em definição": o botão de assinar não aparece. */
  precoCentavos: number | null;
  recursos: string[];
  recomendado: boolean;
};
export type Conta = {
  plano: CodigoPlano;
  situacao: SituacaoConta;
  testeAte: string;
  proximoVencimento: string | null;
  /** Plano que entra no próximo ciclo (descida). */
  planoProximo: CodigoPlano | null;
  /** Só leitura: suspensa, cancelada ou teste vencido. */
  somenteLeitura: boolean;
};
export type PainelDoPlano = {
  conta: Conta;
  plano: Plano;
  uso: { cnpjs: number; pessoas: number };
  planos: Plano[];
};
export type FaturaCriada = { faturaUrl: string };
export type Cobranca = {
  id: string;
  valorCentavos: number;
  vencimento: string;
  situacao: SituacaoCobranca;
  forma: string | null;
  linkFatura: string;
  pagaEm: string | null;
};
/** Detalhe da recusa ao descer de plano: o que sobra acima do novo limite. */
export type SobraAoDescer = { cnpjs: number; pessoas: number };

/* ---------- Rotas ---------- */

export const ROTAS_V1_PLANO = {
  plano: "/api/v1/plano", // GET → PainelDoPlano · PATCH trocarPlanoEntrada (dono) → Conta
  assinar: "/api/v1/plano/assinar", // POST assinarEntrada (dono) → 201 FaturaCriada
  cancelar: "/api/v1/plano/cancelar", // POST cancelarEntrada (dono) → Conta
  cobrancas: "/api/v1/plano/cobrancas", // GET listarCobrancasConsulta (dono) → lista de Cobranca
  webhookAsaas: "/api/v1/webhooks/asaas", // POST com asaas-access-token → 200
} as const;
