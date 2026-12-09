/**
 * Contrato congelado da api/v1 da exportação de dados do escritório (spec 020).
 * Só o dono. Nenhuma rota exige conta ativa: a exportação vale em teste, ativa, em só leitura e
 * cancelada dentro do prazo de apagamento. Exportação que não está `pronta` (ou já passou de 7 dias)
 * recusa o arquivo com 422 REGRA_DE_NEGOCIO e o detalhe `SITUACAO_INVALIDA`; id de outro escritório é 404.
 */
import { z } from "zod";

export const SITUACOES_DA_EXPORTACAO = [
  "na_fila",
  "gerando",
  "pronta",
  "falhou",
  "expirada",
] as const;
export const MOTIVOS_DE_FALHA_DA_EXPORTACAO = [
  "erro_ao_montar",
  "armazenamento",
  "tempo_esgotado",
] as const;

export type SituacaoDaExportacao = (typeof SITUACOES_DA_EXPORTACAO)[number];
export type MotivoDeFalhaDaExportacao = (typeof MOTIVOS_DE_FALHA_DA_EXPORTACAO)[number];

/** Quantas exportações a lista devolve. */
export const EXPORTACOES_NA_LISTA = 10;
/** Quanto tempo o arquivo fica para baixar. */
export const DIAS_DO_ARQUIVO = 7;

/* ---------- Entradas ---------- */

export const pedirExportacaoEntrada = z.strictObject({});
export const listarExportacoesConsulta = z.strictObject({});

/* ---------- Respostas ---------- */

export type Exportacao = {
  id: string;
  situacao: SituacaoDaExportacao;
  tamanhoBytes: number | null;
  criadoEm: string;
  prontaEm: string | null;
  /** Só existe com o arquivo pronto: `prontaEm` mais 7 dias. */
  venceEm: string | null;
  motivoFalha: MotivoDeFalhaDaExportacao | null;
};
export type ArquivoDaExportacao = { url: string; expiraEm: string; nomeDoArquivo: string };

/* ---------- Rotas ---------- */

export const ROTAS_V1_EXPORTACAO = {
  /** GET → lista das 10 últimas (Exportacao) · POST pedirExportacaoEntrada → 202 Exportacao (200 se já havia pedido em andamento) */
  exportacoes: "/api/v1/exportacoes",
  /** GET → ArquivoDaExportacao (URL assinada de 5 minutos) */
  arquivo: (id: string) => `/api/v1/exportacoes/${id}/arquivo`,
} as const;
