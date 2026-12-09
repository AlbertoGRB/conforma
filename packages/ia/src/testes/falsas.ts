import type { PedidoDeTexto, RedatorIA } from "@conforma/dominio/redacao";
import { vi } from "vitest";
import type {
  ConfigDoEscritorio,
  ConsumoDeTokens,
  DependenciasDaRedacao,
} from "../portas/index.ts";

export const AGORA = new Date("2026-11-24T15:00:00.000Z");

export type FalsasDaRedacao = DependenciasDaRedacao & {
  estado: {
    config: ConfigDoEscritorio;
    nomes: string[];
    textosReservados: number;
    reservasRegistradas: number;
    tokens: ConsumoDeTokens;
    pedidosParaIa: PedidoDeTexto[];
    linhasDeLog: string[];
    limiteEsgotado: boolean;
    contaForaDoAr: boolean;
  };
  /** Troca o que a IA falsa responde. */
  responder(texto: string, tokens?: ConsumoDeTokens): void;
  redatorFalso: { redigir: ReturnType<typeof vi.fn> };
};

/** Dependências da redação em memória, sem banco e sem rede. */
export function criarFalsasDaRedacao(): FalsasDaRedacao {
  const estado: FalsasDaRedacao["estado"] = {
    config: { ligada: true, tom: "proximo" },
    nomes: [],
    textosReservados: 0,
    reservasRegistradas: 0,
    tokens: { entrada: 0, saida: 0 },
    pedidosParaIa: [],
    linhasDeLog: [],
    limiteEsgotado: false,
    contaForaDoAr: false,
  };

  const redigir = vi.fn();
  const responder: FalsasDaRedacao["responder"] = (texto, tokens = { entrada: 120, saida: 40 }) => {
    redigir.mockImplementation(async (pedido: PedidoDeTexto) => {
      estado.pedidosParaIa.push(pedido);
      return { texto, tokens, modelo: "gpt-5.4-mini" };
    });
  };
  responder("Olá, {cliente}! Há um ponto de atenção nas suas notas. Um abraço, {escritorio}.");
  const redatorFalso = { redigir };

  return {
    estado,
    redatorFalso,
    responder,
    conta: {
      config: async () => {
        if (estado.contaForaDoAr) throw new Error("banco fora do ar");
        return estado.config;
      },
      nomesConhecidos: async () => estado.nomes,
      reservarTexto: async (_escritorioId, teto) => {
        if (estado.textosReservados >= teto) return false;
        estado.textosReservados += 1;
        return true;
      },
      registrarUso: async (_escritorioId, uso) => {
        estado.reservasRegistradas += uso.reservas;
        estado.tokens = {
          entrada: estado.tokens.entrada + uso.tokens.entrada,
          saida: estado.tokens.saida + uso.tokens.saida,
        };
      },
    },
    redator: redatorFalso as unknown as RedatorIA,
    tempoLimiteMs: 50,
    limitePorMinuto: { maximo: 60, janelaSegundos: 60 },
    tetoMensalDeTextos: 2000,
    consumirLimite: async (_chave, maximo) => ({
      permitido: !estado.limiteEsgotado,
      restante: maximo,
      reiniciaEm: AGORA,
    }),
    agora: () => AGORA,
    registrarLog: (linha) => {
      estado.linhasDeLog.push(linha);
    },
  };
}
