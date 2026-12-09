/**
 * Contrato congelado do domínio da análise (spec 004). Só tipos e constantes: a lógica
 * (`analisarNota`, `descrever`, `entradaHash`, `analiseDesatualizada`, `buracosDeNumeracao`,
 * `projetar2027`) é da frente 004 e entra nesta pasta. Puro: a única dependência de fora é a
 * porta `MotorCalculo`. Dinheiro e alíquota são `Decimal` (texto), nunca number.
 */
import type { Decimal, MotorCalculo, VersaoMotor } from "../motor/index.ts";
import type { NotaLida } from "../nota/index.ts";

export const VERSAO_REGRAS = "1.0.0";
/** Em centavos. Mudar este valor muda `VERSAO_REGRAS`. */
export const LIMITE_DO_CENTAVO = 1n;
export const TETO_DE_PENDENCIAS_POR_NOTA = 200;

/** Listas fechadas: o contrato da API (`v1-analise.ts`) reexporta estas mesmas listas. */
export const CODIGOS_DE_PENDENCIA = [
  "xml_fora_do_leiaute",
  "grupo_ibscbs_ausente",
  "classificacao_incompativel",
  "indicador_incompativel",
  "local_incidencia_diferente",
  "base_diferente",
  "desconto_fora_da_base",
  "ibs_esfera_errada",
  "ibs_diferente",
  "cbs_diferente",
  "arredondamento_um_centavo",
  "total_nao_fecha",
] as const;
export const SEVERIDADES = ["bloqueia", "corrigir", "revisar"] as const;
export const SITUACOES_DA_PENDENCIA = ["aberta", "corrigida", "ignorada", "obsoleta"] as const;
export const MOTIVOS_PARA_IGNORAR = [
  "nao_se_aplica",
  "risco_aceito",
  "erro_do_conforma",
  "outro",
] as const;
export const RESULTADOS_DA_ANALISE = [
  "conforme",
  "com_pendencia",
  "nao_apurado",
  "fora_da_reforma",
] as const;
export const MOTIVOS_NAO_APURADO = [
  "leitor_desatualizado",
  "nota_de_homologacao",
  "tributacao_nao_coberta",
  "nfse_prestador_do_simples",
  "mei_fora_do_escopo",
  "regime_ausente",
  "simples_nao_calculado",
  "aliquota_simples_ausente",
  "local_de_incidencia_nao_lido",
  "base_nao_calculada",
  "dado_ausente_na_nota",
  "consulta_do_motor_falhou",
  "erro_do_motor",
  "contrato_do_motor",
  "entrada_recusada_pelo_motor",
] as const;

export type CodigoDePendencia = (typeof CODIGOS_DE_PENDENCIA)[number];
export type Severidade = (typeof SEVERIDADES)[number];
export type SituacaoDaPendencia = (typeof SITUACOES_DA_PENDENCIA)[number];
export type MotivoParaIgnorar = (typeof MOTIVOS_PARA_IGNORAR)[number];
export type ResultadoDaAnalise = (typeof RESULTADOS_DA_ANALISE)[number];
export type MotivoNaoApurado = (typeof MOTIVOS_NAO_APURADO)[number];

/** Só isto pode ser gravado em `pendencia.dados`. Nunca nome, descrição, CPF ou trecho de XML. */
export type DadosDaPendencia = {
  /** REG-011, VSN-047... */
  codigoDoMotor?: string;
  /** Só em xml_fora_do_leiaute, já saneada pelo adaptador. */
  mensagemDoLeiaute?: string;
  ncm?: string;
  nbs?: string;
  cst?: string;
  cClassTrib?: string;
  cIndOp?: string;
  /** Classificações ou indicadores válidos (até 30). */
  admitidas?: string[];
  aliquotaDeclarada?: Decimal;
  aliquotaMotor?: Decimal;
  aliquotaUfDeclarada?: Decimal;
  aliquotaMunDeclarada?: Decimal;
  aliquotaUfMotor?: Decimal;
  aliquotaMunMotor?: Decimal;
  municipioDeclarado?: string;
  municipioEsperado?: string;
  localDoMotor?: string;
  campoDoTotal?: "vBC" | "vCBS" | "vIBS" | "IBSCBSTot";
  descontoDoItem?: Decimal;
  componentes?: string[];
  /** Até 50. */
  itensAfetados?: number[];
};

export type PendenciaNova = {
  codigo: CodigoDePendencia;
  severidade: Severidade;
  /** 0 = a nota inteira. */
  item: number;
  /** "" quando não há. */
  campo: string;
  declarado: Decimal | null;
  motor: Decimal | null;
  unidade: "reais" | "percentual" | null;
  impactoCentavos: bigint | null;
  dados: DadosDaPendencia;
  chaveDaCausa: string;
};
export type NaoApurado = {
  item: number | null;
  motivo: MotivoNaoApurado;
  codigoDoMotor: string | null;
  grupos?: string[];
};
export type ValoresDoItem = {
  baseCalculo: Decimal | null;
  ibsUf: { aliquota: Decimal | null; valor: Decimal | null } | null;
  ibsMun: { aliquota: Decimal | null; valor: Decimal | null } | null;
  ibs: { aliquota: Decimal | null; valor: Decimal | null } | null;
  cbs: { aliquota: Decimal | null; valor: Decimal | null } | null;
};
export type ItemComparado = {
  n: number;
  situacao: "conferido" | "parcial" | "nao_apurado" | "sem_grupo";
  estadoNoMotor: string | null;
  codigosDoMotor: string[];
  baseDoMotor: Decimal | null;
  declarado: ValoresDoItem | null;
  motor: ValoresDoItem | null;
  /** Fatia do bruto do motor; só para item com pendência ou não apurado. */
  memoriaDeCalculo: unknown | null;
};
export type Conferencias = {
  leiaute: "ok" | "invalido" | "herdado" | "nao_conferido";
  aliquota: "motor" | "referencia" | "nao_verificada";
  pendenciasTruncadas: number;
};

export type AliquotaDeReferencia = {
  vigenciaInicio: string;
  vigenciaFim: string | null;
  uf: string | null;
  municipioIbge: string | null;
  cbs: Decimal;
  ibsEstadual: Decimal;
  ibsMunicipal: Decimal;
};
export type EntradaDaAnalise = {
  notaId: string;
  nota: NotaLida;
  simples: { cAtivSN: string | null; aliquotas: { pIBS: Decimal; pCBS: Decimal } | null };
  /** Linha vigente no fato gerador (2027 em diante). */
  referencia: AliquotaDeReferencia | null;
  /** Para a projeção do valor em jogo. */
  referencia2027: AliquotaDeReferencia | null;
};
export type PortasDaAnalise = {
  motor: MotorCalculo;
  /** null = XML já apagado. */
  xml(): Promise<string | null>;
};
export type VersoesDoMotor = {
  regimeRegular: VersaoMotor | null;
  simplesNacional: VersaoMotor | null;
};
export type AnaliseFeita = {
  resultado: ResultadoDaAnalise;
  simulado: boolean;
  versaoMotor: VersoesDoMotor;
  conferencias: Conferencias;
  itens: ItemComparado[];
  pendencias: PendenciaNova[];
  naoApurado: NaoApurado[];
  /** O que esta análise realmente verificou. */
  conferidos: CodigoDePendencia[];
};
export type AnaliseAdiada = { adiada: true; motivo: "motor_indisponivel" | "versao_mudou" };

/** Texto do catálogo estático (`catalogo.ts`). `campos` são os campos da nota que a pendência aponta. */
export type ItemDoCatalogoDePendencias = {
  titulo: string;
  severidade: Severidade;
  /** O que está errado, em texto fixo; os valores da nota entram em `descrever`, não aqui. */
  oQueEstaErrado: string;
  impacto: string;
  orientacao: string;
  campos: string[];
};
export type ItemDoCatalogoDeMotivos = { titulo: string; oQueFazer: string };
