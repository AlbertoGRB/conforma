import type {
  CodigoDePendencia,
  DadosDaPendencia,
  MotivoParaIgnorar,
  Severidade,
  SituacaoDaPendencia,
} from "@conforma/dominio/analise";
import type { VersaoMotor } from "@conforma/dominio/motor";
import type {
  MOTIVOS_DE_NOTA_FALTANDO,
  TIPOS_DE_NOTA_FALTANDO,
} from "@/shared/contratos/v1-analise";

type ModeloDaNota = "nfe" | "nfce" | "nfse";
type TipoDeNotaFaltando = (typeof TIPOS_DE_NOTA_FALTANDO)[number];
type MotivoDeNotaFaltando = (typeof MOTIVOS_DE_NOTA_FALTANDO)[number];

/**
 * O que a análise precisa do banco. Cada método é uma função `public` do Postgres chamada com a sessão
 * da pessoa: o escritório e o papel são conferidos lá dentro, e `null` quer dizer "não existe para você".
 * Datas de competência chegam como `AAAA-MM-01`.
 */

export type Paginado<T> = { total: number; itens: T[] };
type Numero = number | string;

export type LinhaDoPlacar = {
  cliente_id: string;
  cliente_nome: string;
  responsavel_id: string | null;
  notas_conferidas: number;
  conformes: number;
  com_problema: number;
  abertas: number;
  corrigidas: number;
  ignoradas: number;
  bloqueia_apontadas: number;
  bloqueia_abertas: number;
  corrigir_apontadas: number;
  corrigir_abertas: number;
  revisar_apontadas: number;
  revisar_abertas: number;
  causas_abertas: number;
  nao_apuradas: number;
  simuladas: number;
  fora_da_reforma: number;
  sem_analise: number;
  notas_faltando: number;
  /** O banco devolve nulo quando nenhuma nota do cliente tem valor em jogo (por exemplo, nada de 2027). */
  valor_em_jogo_centavos: Numero | null;
  valor_em_jogo_2027_centavos: Numero | null;
  valor_conferido: Numero;
  avaliacao_corrigidas: number;
  avaliacao_discordancia: number;
  avaliacao_abertas: number;
};

export type LinhaDaCausa = {
  id: string;
  clienteId: string;
  clienteNome: string;
  codigo: CodigoDePendencia;
  severidade: Severidade;
  simulado: boolean;
  situacao: SituacaoDaPendencia;
  motivoParaIgnorar: MotivoParaIgnorar | null;
  notasAbertas: number;
  notasTotal: number;
  pendenciasAbertas: number;
  pendenciasTotal: number;
  valorEmJogoCentavos: Numero | null;
  valorEmJogo2027Centavos: Numero | null;
  primeiraEmissao: string;
  ultimaEmissao: string;
  baixadaEm: string | null;
  baixadaPor: string | null;
  exemplo: {
    declarado: Numero | null;
    motor: Numero | null;
    unidade: "reais" | "percentual" | null;
    dados: DadosDaPendencia;
  } | null;
};

export type LinhaDaPendencia = {
  id: string;
  causaId: string;
  notaId: string;
  clienteId: string;
  nota?: {
    id: string;
    numero: string;
    modelo: "nfe" | "nfce" | "nfse";
    serie: string | null;
    emitidaEm: string;
  };
  codigo: CodigoDePendencia;
  severidade: Severidade;
  item: number | null;
  campo: string | null;
  situacao: SituacaoDaPendencia;
  motivoParaIgnorar: MotivoParaIgnorar | null;
  simulado: boolean;
  declarado: Numero | null;
  motor: Numero | null;
  unidade: "reais" | "percentual" | null;
  impactoCentavos: Numero | null;
  impacto2027Centavos: Numero | null;
  dados: DadosDaPendencia;
  detectadaEm: string;
  baixadaEm: string | null;
  baixadaPor: string | null;
};

export type LinhaDaNota = {
  id: string;
  clienteId: string;
  clienteNome: string;
  modelo: "nfe" | "nfce" | "nfse";
  numero: string;
  serie: string | null;
  /** A chave inteira sobe até o serviço, que a mascara. */
  chave: string;
  emitidaEm: string;
  competencia: string;
  valorTotal: string;
  resultado: string;
  motivosNaoApurado: string[] | null;
  simulado: boolean | null;
  pendenciasAbertas: number | null;
  piorSeveridade: Severidade | null;
};

export type DetalheDaAnalise = {
  nota: Omit<
    LinhaDaNota,
    "resultado" | "motivosNaoApurado" | "simulado" | "pendenciasAbertas" | "piorSeveridade"
  > & {
    situacao: "lida" | "cancelada" | "fora_da_reforma" | "recebida";
    xmlDisponivel: boolean;
    totais: { vBC?: string; vIBS?: string; vCBS?: string } | null;
    clienteSituacao: string;
    contaSituacao: string;
  };
  atual: {
    resultado: string;
    simulado: boolean;
    primeiraConclusiva: "conforme" | "com_pendencia" | null;
    pendenciasAbertas: number;
    piorSeveridade: Severidade | null;
  } | null;
  analise: {
    id: string;
    resultado: string;
    simulado: boolean;
    criadaEm: string;
    versaoRegras: string;
    versaoLeitor: string;
    versaoMotor: { regimeRegular: unknown; simplesNacional: unknown };
    conferencias: unknown;
    itens: unknown[];
    naoApurado: { item: number | null; motivo: string; codigoDoMotor: string | null }[];
  } | null;
  pendencias: LinhaDaPendencia[];
  historico: { analiseId: string; criadaEm: string; resultado: string; motorApp: string | null }[];
};

export type LinhaDeNotaFaltando = {
  id: string;
  clienteId: string;
  clienteNome: string;
  tipo: "numeracao" | "cliente_sem_nota";
  modelo: "nfe" | "nfce" | null;
  serie: string | null;
  competencia: string | null;
  numeroDe: string | null;
  numeroAte: string | null;
  situacao: "aberta" | "chegou" | "ignorada";
  motivo: "inutilizada" | "nao_emitida" | "outro" | null;
};

export type SimplesLido = {
  cAtivSN: string | null;
  aliquotas: { competencia: string; pIBS: string; pCBS: string }[];
};

export type FiltrosDeCausas = {
  id?: string | undefined;
  situacao?: SituacaoDaPendencia | undefined;
  severidade?: Severidade | undefined;
  codigo?: string | undefined;
  clienteId?: string | undefined;
  responsavelId?: string | undefined;
  competencia?: string | undefined;
  simulado?: boolean | undefined;
  ordem: string;
  pagina: number;
  porPagina: number;
};
export type FiltrosDeNotas = {
  clienteId?: string | undefined;
  competencia?: string | undefined;
  resultado?: string | undefined;
  motivo?: string | undefined;
  modelo?: ModeloDaNota | undefined;
  numero?: string | undefined;
  comPendenciaAberta?: boolean | undefined;
  chave?: string | undefined;
  pagina: number;
  porPagina: number;
};
export type FiltrosDeFaltando = {
  id?: string | undefined;
  tipo?: TipoDeNotaFaltando | undefined;
  clienteId?: string | undefined;
  situacao?: "aberta" | "chegou" | "ignorada" | undefined;
  pagina: number;
  porPagina: number;
};

export type AcaoDeBaixa = "corrigir" | "ignorar" | "reabrir";

export interface RepositorioDaAnalise {
  placar(filtros: {
    competencia?: string | undefined;
    clienteId?: string | undefined;
    responsavelId?: string | undefined;
  }): Promise<LinhaDoPlacar[]>;
  /** Cada versão de motor das análises vigentes do cliente, uma vez; sem competência, todas. */
  versoesDoMotor(clienteId: string, competencia: string | undefined): Promise<VersaoMotor[]>;
  causas(filtros: FiltrosDeCausas): Promise<Paginado<LinhaDaCausa>>;
  pendenciasDaCausa(
    causaId: string,
    filtros: { situacao?: SituacaoDaPendencia | undefined; pagina: number; porPagina: number },
  ): Promise<Paginado<LinhaDaPendencia>>;
  notas(filtros: FiltrosDeNotas): Promise<Paginado<LinhaDaNota>>;
  detalhe(notaId: string): Promise<DetalheDaAnalise | null>;
  faltando(filtros: FiltrosDeFaltando): Promise<Paginado<LinhaDeNotaFaltando>>;
  /** `null`: a causa não existe para quem chama. Número: quantas pendências mudaram. */
  baixarCausa(
    acao: AcaoDeBaixa,
    id: string,
    motivo: MotivoParaIgnorar | null,
  ): Promise<number | null>;
  baixarPendencia(
    acao: AcaoDeBaixa,
    id: string,
    motivo: MotivoParaIgnorar | null,
  ): Promise<number | null>;
  ignorarFaltando(id: string, motivo: MotivoDeNotaFaltando): Promise<number | null>;
  lerSimples(clienteId: string): Promise<SimplesLido | null>;
  salvarSimples(
    clienteId: string,
    cAtivSN: string | null,
    aliquotas: { competencia: string; pIBS: string; pCBS: string }[],
  ): Promise<boolean>;
  reanalisar(
    alvo: { notaId: string } | { clienteId: string; competencia?: string | undefined },
    idRequisicao: string,
  ): Promise<number | null>;
}

export type DependenciasDaAnalise = { repositorio: RepositorioDaAnalise };
