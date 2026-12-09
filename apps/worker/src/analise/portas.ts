import type { AliquotaDeReferencia } from "@conforma/dominio/analise";
import type { NotaLida } from "@conforma/dominio/nota";

/** O que o consumidor da análise lê do banco: um recorte da nota e do cliente, sem o resto. */
export type ContextoDoWorker = {
  nota: {
    id: string;
    escritorioId: string;
    clienteId: string;
    situacao: "lida" | "cancelada" | "fora_da_reforma" | "recebida";
    caminhoXml: string | null;
    xmlApagadoEm: string | null;
    versaoLeitor: string;
    lida: NotaLida;
  };
  clienteSituacao: string;
  contaSituacao: string;
  cAtivSN: string | null;
  aliquotasSimples: { pIBS: string; pCBS: string } | null;
  referencia: AliquotaDeReferencia | null;
  referencia2027: AliquotaDeReferencia | null;
  /** Resultado do leiaute da análise anterior, para marcar "herdado" quando o XML já foi apagado. */
  leiauteAnterior: string | null;
};

export type AnaliseParaGravar = Record<string, unknown>;

export interface RepositorioDeAnalise {
  contexto(notaId: string): Promise<ContextoDoWorker | null>;
  gravar(escritorioId: string, notaId: string, analise: AnaliseParaGravar): Promise<boolean>;
  notasSemAnalise(limite: number): Promise<{ notaId: string; escritorioId: string }[]>;
  recalcularNumeracao(limite: number): Promise<number>;
  /** `null` = a competência anterior, a partir do dia 6. */
  avaliarClientesSemNota(competencia: string | null): Promise<number>;
}

export interface LeitorDeXml {
  /** `null` quando o arquivo já não existe. */
  ler(caminho: string): Promise<string | null>;
}
