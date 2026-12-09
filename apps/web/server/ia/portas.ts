import type { ExplicadorIA } from "@conforma/dominio/ajuda";
import type { ConfigDoEscritorio, DependenciasDaRedacao } from "@conforma/ia/portas";

export type {
  ConfigDoEscritorio,
  ConsumirLimite,
  ConsumoDeTokens,
  ContaDaIa,
  DependenciasDaRedacao,
  ResultadoLimite,
} from "@conforma/ia/portas";

export type UsoDoMes = { mes: string; chamadas: number; reservas: number };

/** O que as telas leem e o dono muda: sempre com a sessão da pessoa, então o RLS vale. */
export interface RepositorioIa {
  config(escritorioId: string): Promise<ConfigDoEscritorio>;
  salvarConfig(escritorioId: string, campos: Partial<ConfigDoEscritorio>): Promise<void>;
  /** Do mês mais novo para o mais antigo. */
  uso(escritorioId: string): Promise<UsoDoMes[]>;
}

/** A redação (compartilhada com o worker) mais o que só o web usa: telas e assistente. */
export type DependenciasDaIa = DependenciasDaRedacao & {
  repositorio: RepositorioIa;
  /** O assistente de uso (019); nulo sem chave, e a resposta sai do manual. */
  explicador: ExplicadorIA | null;
  modelo: string;
};
