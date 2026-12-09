/**
 * Contrato congelado do domínio do relatório do cliente (spec 007). Só tipos e constantes: a lógica
 * (`montarDados`, `dadosValidos`, `compor`, formatadores, `recadoComDadoPessoal`, `pedidoDoRecado`...)
 * é da frente 007 e entra nesta pasta. Puro: sem pdfmake, sem relógio, sem env.
 */
import type { Decimal } from "../motor/index.ts";
import type { CodigoDePendencia, Severidade } from "../analise/index.ts";

/** Muda quando o desenho do relatório muda. */
export const VERSAO_DO_MODELO = 1;
export const TETO_DE_CAUSAS = 10;
export const TETO_DE_AVISOS_DE_FALTA = 20;
export const TETO_DE_NOTAS_NO_ANEXO = 200;
export const TAMANHO_MAXIMO_DO_RECADO = 1200;
export const VALIDADE_DO_RASCUNHO_HORAS = 24;
export const COR_PADRAO_DA_MARCA = "#1D3A6E";

export type Linguagem = "dono" | "fiscal";
export type SecaoDoRelatorio = "resumo" | "valor_em_jogo" | "pendencias" | "anexo_de_notas";
export type OrigemDoRecado = "ia" | "reserva" | "editado";
export type AvisoDoRelatorio =
  | "competencia_em_andamento"
  | "projecao_2027_parcial"
  | "logo_omitido"
  | "nome_ocultado"
  | "tem_simuladas";

/** O retrato: só isto é gravado e só isto chega ao PDF. Nunca CPF, tomador, descrição, NCM, NBS nem valor de nota. */
export type DadosDoRelatorio = {
  versaoDoModelo: number;
  /** ISO, hora do servidor. */
  retratoEm: string;
  /** yyyy-MM */
  competencia: string;
  linguagem: Linguagem;
  secoes: SecaoDoRelatorio[];
  escritorio: { nome: string; corHex: string; logoCaminho: string | null };
  cliente: { nome: string | null; cnpj: string; nomeOcultado: boolean };
  placar: {
    notasConferidas: number;
    conformidadeBp: number;
    abertas: number;
    corrigidas: number;
    ignoradas: number;
    bloqueiamApontadas: number;
    naoApuradas: number;
    simuladas: number;
    foraDaReforma: number;
    valorEmJogo: Decimal;
    valorEmJogo2027: Decimal | null;
    /** Só com o pedido P1; nulo omite a linha. */
    valorConferido: Decimal | null;
  };
  anterior: { competencia: string; conformidadeBp: number } | null;
  /** Título e orientação vêm do catálogo da 004. */
  causas: {
    codigo: CodigoDePendencia;
    severidade: Severidade;
    simulado: boolean;
    notasAbertas: number;
    valorEmJogo: Decimal | null;
    titulo: string;
    orientacao: string;
  }[];
  causasRestantes: number;
  faltando: {
    tipo: "numeracao" | "cliente_sem_nota";
    modelo: "nfe" | "nfce" | null;
    serie: string | null;
    numeroDe: string | null;
    numeroAte: string | null;
    competencia: string | null;
  }[];
  faltandoRestantes: number;
  notas: {
    modelo: "nfe" | "nfce" | "nfse";
    numero: string;
    serie: string | null;
    emitidaEm: string;
    piorSeveridade: Severidade | null;
  }[];
  notasRestantes: number;
  recado: { texto: string; origem: OrigemDoRecado } | null;
  /** Motor nulo até o pedido P2. */
  versoes: { regras: string; motor: string | null };
  avisos: AvisoDoRelatorio[];
};

export type RecusaDoRelatorio =
  "SEM_NOTAS_CONFERIDAS" | "ANALISE_EM_ANDAMENTO" | "COMPETENCIA_FUTURA";
