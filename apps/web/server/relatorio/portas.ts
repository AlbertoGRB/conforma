import type { DadosDoRelatorio, Linguagem, SecaoDoRelatorio } from "@conforma/dominio/relatorio";
import type {
  Causa,
  NotaAnalisada,
  NotaFaltando,
  ResumoDoCliente,
} from "@/shared/contratos/v1-analise";
import type { Contexto } from "../portas";

/** Lê pelo serviço da 004, com a sessão da pessoa: o RLS é o da 004. */
export interface FonteDaAnalise {
  placar(ctx: Contexto, clienteId: string, competencia: string): Promise<ResumoDoCliente>;
  causasAbertas(ctx: Contexto, clienteId: string, competencia: string): Promise<Causa[]>;
  faltando(ctx: Contexto, clienteId: string): Promise<NotaFaltando[]>;
  notasComPendencia(
    ctx: Contexto,
    clienteId: string,
    competencia: string,
    limite: number,
  ): Promise<{ itens: NotaAnalisada[]; total: number }>;
  catalogo(ctx: Contexto): Promise<{ versaoRegras: string }>;
}

export type SituacaoDoRelatorio = "rascunho" | "na_fila" | "gerando" | "pronto" | "falhou";

export type LinhaDoRelatorio = {
  id: string;
  clienteId: string;
  /** yyyy-MM */
  competencia: string;
  linguagem: Linguagem;
  secoes: SecaoDoRelatorio[];
  situacao: SituacaoDoRelatorio;
  motivoFalha: string | null;
  recadoOrigem: "ia" | "reserva" | "editado" | null;
  recado: string | null;
  tamanhoBytes: number | null;
  paginas: number | null;
  criadoEm: string;
  geradoEm: string | null;
};

export type NovoRelatorio = {
  clienteId: string;
  competencia: string;
  linguagem: Linguagem;
  secoes: SecaoDoRelatorio[];
  dados: DadosDoRelatorio;
  recado: string | null;
  recadoOrigem: "ia" | "reserva" | "editado" | null;
  versaoRegras: string;
};

/** O banco recusou por regra de negócio; `motivo` é o código das funções (ex.: `rascunho_vencido`). */
export class RecusaDoBanco extends Error {
  readonly motivo: string;
  constructor(motivo: string) {
    super(`recusa do banco: ${motivo}`);
    this.name = "RecusaDoBanco";
    this.motivo = motivo;
  }
}

export interface RepositorioDeRelatorios {
  existente(clienteId: string, competencia: string, linguagem: Linguagem): Promise<string | null>;
  criar(novo: NovoRelatorio): Promise<{ id: string; criado: boolean } | null>;
  editarRecado(id: string, recado: string): Promise<boolean>;
  pedirGeracao(id: string, idRequisicao: string): Promise<SituacaoDoRelatorio | null>;
  detalhe(id: string): Promise<{ linha: LinhaDoRelatorio; dados: unknown } | null>;
  caminhoParaBaixar(id: string): Promise<string | null>;
  /** Devolve o caminho do arquivo a apagar no Storage ('' quando não há); nulo se não for visível. */
  apagar(id: string): Promise<string | null>;
  listar(filtros: {
    clienteId?: string | undefined;
    competencia?: string | undefined;
    situacao?: SituacaoDoRelatorio | undefined;
    pagina: number;
    porPagina: number;
  }): Promise<{ itens: LinhaDoRelatorio[]; total: number }>;
}

export interface ArmazenamentoDeRelatorios {
  urlAssinada(caminho: string, segundos: 60): Promise<string>;
  apagar(caminho: string): Promise<void>;
}

export type DependenciasDoRelatorio = {
  fonte: FonteDaAnalise;
  repositorio: RepositorioDeRelatorios;
  armazenamento: ArmazenamentoDeRelatorios;
};
