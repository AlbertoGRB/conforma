import type {
  MotivoDeFalhaDaExportacao,
  SituacaoDaExportacao,
} from "@/shared/contratos/v1-exportacao";

export type LinhaDaExportacao = {
  id: string;
  situacao: SituacaoDaExportacao;
  tamanhoBytes: number | null;
  criadoEm: string;
  prontaEm: string | null;
  expiraEm: string | null;
  motivoFalha: MotivoDeFalhaDaExportacao | null;
};

/** O banco recusou por regra (`situacao_invalida`): exportação que não está pronta ou já venceu. */
export class RecusaDaExportacao extends Error {
  readonly motivo: string;
  constructor(motivo: string) {
    super(`recusa do banco: ${motivo}`);
    this.name = "RecusaDaExportacao";
    this.motivo = motivo;
  }
}

/** Sempre com a sessão da pessoa: a RLS e as funções do banco conferem que é o dono. */
export interface RepositorioDeExportacoes {
  /** Nulo quando a pessoa não é dono do escritório. */
  pedir(escritorioId: string): Promise<{ id: string; criado: boolean } | null>;
  detalhe(id: string): Promise<LinhaDaExportacao | null>;
  listar(limite: number): Promise<LinhaDaExportacao[]>;
  /** Grava a trilha antes de devolver o caminho; nulo se não for visível. */
  caminhoParaBaixar(id: string): Promise<string | null>;
}

export interface ArmazenamentoDeExportacoes {
  urlAssinada(caminho: string, segundos: 300): Promise<string>;
}

export type DependenciasDaExportacao = {
  repositorio: RepositorioDeExportacoes;
  armazenamento: ArmazenamentoDeExportacoes;
};
