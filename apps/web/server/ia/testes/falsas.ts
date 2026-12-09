import type { ExplicadorIA, PedidoDeExplicacao } from "@conforma/dominio/ajuda";
import { criarFalsasDaRedacao, type FalsasDaRedacao } from "@conforma/ia/testes";
import { vi } from "vitest";
import type { ConsumoDeTokens, DependenciasDaIa, UsoDoMes } from "../portas";

export { AGORA } from "@conforma/ia/testes";

export type FalsasDaIa = DependenciasDaIa &
  FalsasDaRedacao & {
    estado: FalsasDaRedacao["estado"] & {
      uso: UsoDoMes[];
      explicacoesPedidas: PedidoDeExplicacao[];
    };
    /** Troca o que o assistente falso explica. */
    explicar(texto: string, tokens?: ConsumoDeTokens): void;
    explicadorFalso: { explicar: ReturnType<typeof vi.fn> };
  };

/** Dependências da IA em memória, sem banco e sem rede: servem aos testes de rota e de redação. */
export function criarFalsasDaIa(): FalsasDaIa {
  const base = criarFalsasDaRedacao();
  const estado = Object.assign(base.estado, {
    uso: [] as UsoDoMes[],
    explicacoesPedidas: [] as PedidoDeExplicacao[],
  });

  const explicarFn = vi.fn();
  const explicar: FalsasDaIa["explicar"] = (texto, tokens = { entrada: 900, saida: 60 }) => {
    explicarFn.mockImplementation(async (pedido: PedidoDeExplicacao) => {
      estado.explicacoesPedidas.push(pedido);
      return { texto, tokens, modelo: "gpt-5.4-mini" };
    });
  };
  explicar("Esta tela mostra o resumo da carteira no mês.");
  const explicadorFalso = { explicar: explicarFn };

  return {
    ...base,
    estado,
    explicadorFalso,
    explicar,
    repositorio: {
      config: async () => estado.config,
      salvarConfig: async (_escritorioId, campos) => {
        estado.config = { ...estado.config, ...campos };
      },
      uso: async () => estado.uso,
    },
    explicador: explicadorFalso as unknown as ExplicadorIA,
    modelo: "gpt-5.4-mini",
  };
}
