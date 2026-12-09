import type { RedatorIA, Tom } from "@conforma/dominio/redacao";

export type ConfigDoEscritorio = { ligada: boolean; tom: Tom };
export type ConsumoDeTokens = { entrada: number; saida: number };

export type ResultadoLimite = { permitido: boolean; restante: number; reiniciaEm: Date };
export type ConsumirLimite = (
  chave: string,
  maximo: number,
  janelaSegundos: number,
) => Promise<ResultadoLimite>;

/** O que a redação precisa do banco, sem sessão de pessoa (service_role). */
export interface ContaDaIa {
  config(escritorioId: string): Promise<ConfigDoEscritorio>;
  /** Nomes de cliente, contato, responsável e escritório, para a guarda de entrada. */
  nomesConhecidos(escritorioId: string): Promise<string[]>;
  /** Reserva um texto no mês; false quando o teto já foi usado. Atômica no banco. */
  reservarTexto(escritorioId: string, teto: number): Promise<boolean>;
  registrarUso(
    escritorioId: string,
    uso: { reservas: number; tokens: ConsumoDeTokens },
  ): Promise<void>;
}

/** Tudo o que `redigirComGuardas` usa, injetado por quem chama (o web e o worker). */
export type DependenciasDaRedacao = {
  conta: ContaDaIa;
  /** Nulo quando não há chave da API: todo texto sai da reserva. */
  redator: RedatorIA | null;
  tempoLimiteMs: number;
  /** Chamadas por janela, por escritório. */
  limitePorMinuto: { maximo: number; janelaSegundos: number };
  /** Textos por mês e por escritório. */
  tetoMensalDeTextos: number;
  consumirLimite: ConsumirLimite;
  agora: () => Date;
  registrarLog: (linha: string) => void;
};
