/**
 * Consumo das filas pgmq (onda 2). Cada módulo registra consumidores; esta parte só lê, valida,
 * chama, apaga, adia ou arquiva. O conteúdo da mensagem nunca vai para o log, só o id e o motivo.
 */
import type { z } from "zod";

export const FILAS = [
  "lotes",
  "analises",
  "cobranca",
  "mensagens",
  "whatsapp_eventos",
  "rotinas",
  "avisos",
  "relatorios",
] as const;
export type NomeFila = (typeof FILAS)[number];

export type MensagemDaFila = {
  id: number;
  tentativas: number;
  enfileiradaEm: string;
  mensagem: unknown;
};

export interface PortaFila {
  enviar(
    fila: NomeFila,
    mensagem: Record<string, unknown>,
    atrasoSegundos?: number,
  ): Promise<number>;
  ler(fila: NomeFila, visibilidadeSegundos: number, quantidade: number): Promise<MensagemDaFila[]>;
  apagar(fila: NomeFila, id: number): Promise<void>;
  arquivar(fila: NomeFila, id: number): Promise<void>;
  /** Devolve a mensagem à fila depois de `segundos`. */
  adiar(fila: NomeFila, id: number, segundos: number): Promise<void>;
}

export type Registrador = (
  evento: string,
  campos?: Record<string, string | number | boolean | null>,
) => void;

/** Erro que vale tentar de novo (rede, 5xx de terceiro, timeout). Qualquer outro erro arquiva a mensagem. */
export class ErroTemporario extends Error {
  readonly esperaSegundos: number;
  constructor(mensagem: string, esperaSegundos = 30) {
    super(mensagem);
    this.name = "ErroTemporario";
    this.esperaSegundos = esperaSegundos;
  }
}

export type ContextoDoConsumidor = { idMensagem: number; tentativas: number; log: Registrador };

export type Consumidor<T> = {
  fila: NomeFila;
  /** A mensagem chega validada; inválida vai direto para o arquivo. */
  esquema: z.ZodType<T>;
  processar(mensagem: T, contexto: ContextoDoConsumidor): Promise<void>;
  /** Tempo escondida enquanto processa. Padrão: 60 s. */
  visibilidadeSegundos?: number;
  /** Acima disso vai para o arquivo. Padrão: 5. */
  maxTentativas?: number;
  /** Quantas lê por vez. Padrão: 1. */
  quantidade?: number;
};

/** Consumidor com o tipo apagado, para caber numa lista só. */
export type ConsumidorRegistrado = {
  fila: NomeFila;
  visibilidadeSegundos: number;
  maxTentativas: number;
  quantidade: number;
  processarBruto(mensagem: unknown, contexto: ContextoDoConsumidor): Promise<"ok" | "invalida">;
};

export function definirConsumidor<T>(c: Consumidor<T>): ConsumidorRegistrado {
  return {
    fila: c.fila,
    visibilidadeSegundos: c.visibilidadeSegundos ?? 60,
    maxTentativas: c.maxTentativas ?? 5,
    quantidade: c.quantidade ?? 1,
    async processarBruto(mensagem, contexto) {
      const validada = c.esquema.safeParse(mensagem);
      if (!validada.success) return "invalida";
      await c.processar(validada.data, contexto);
      return "ok";
    },
  };
}

/** Lê um lote de mensagens do consumidor e trata cada uma. Devolve quantas leu. */
export async function processarUmaVez(
  fila: PortaFila,
  consumidor: ConsumidorRegistrado,
  log: Registrador,
): Promise<number> {
  const lidas = await fila.ler(
    consumidor.fila,
    consumidor.visibilidadeSegundos,
    consumidor.quantidade,
  );
  for (const lida of lidas) {
    const campos = { fila: consumidor.fila, idMensagem: lida.id, tentativas: lida.tentativas };
    if (lida.tentativas > consumidor.maxTentativas) {
      await fila.arquivar(consumidor.fila, lida.id);
      log("mensagem_esgotada", campos);
      continue;
    }
    try {
      const resultado = await consumidor.processarBruto(lida.mensagem, {
        idMensagem: lida.id,
        tentativas: lida.tentativas,
        log,
      });
      if (resultado === "invalida") {
        await fila.arquivar(consumidor.fila, lida.id);
        log("mensagem_invalida", campos);
        continue;
      }
      await fila.apagar(consumidor.fila, lida.id);
      log("mensagem_processada", campos);
    } catch (erro) {
      if (erro instanceof ErroTemporario) {
        await fila.adiar(consumidor.fila, lida.id, erro.esperaSegundos);
        log("mensagem_adiada", { ...campos, esperaSegundos: erro.esperaSegundos });
      } else {
        await fila.arquivar(consumidor.fila, lida.id);
        log("mensagem_falhou", {
          ...campos,
          tipoDoErro: erro instanceof Error ? erro.name : typeof erro,
        });
      }
    }
  }
  return lidas.length;
}

/** Rotinas do pg_cron chegam pela fila `rotinas` com o nome; cada módulo registra as suas. */
export type Rotina = (contexto: ContextoDoConsumidor) => Promise<void>;
export type Rotinas = Record<string, Rotina>;

export function consumidorDeRotinas(
  rotinas: Rotinas,
  esquema: z.ZodType<{ rotina: string }>,
): ConsumidorRegistrado {
  return definirConsumidor({
    fila: "rotinas",
    esquema,
    visibilidadeSegundos: 300,
    maxTentativas: 3,
    async processar({ rotina }, contexto) {
      const executar = rotinas[rotina];
      if (!executar) throw new Error(`rotina desconhecida: ${rotina}`);
      await executar(contexto);
    },
  });
}

/** Laço de leitura: cada consumidor espera `intervaloMs` quando a fila vem vazia. */
export function iniciarConsumidores(
  fila: PortaFila,
  consumidores: ConsumidorRegistrado[],
  log: Registrador,
  opcoes: { intervaloMs?: number } = {},
): { parar(): Promise<void> } {
  const intervaloMs = opcoes.intervaloMs ?? 2000;
  let ativo = true;
  const lacos = consumidores.map(async (consumidor) => {
    while (ativo) {
      let lidas = 0;
      try {
        lidas = await processarUmaVez(fila, consumidor, log);
      } catch (erro) {
        log("fila_indisponivel", {
          fila: consumidor.fila,
          tipoDoErro: erro instanceof Error ? erro.name : typeof erro,
        });
      }
      if (lidas === 0 && ativo) await new Promise((ok) => setTimeout(ok, intervaloMs));
    }
  });
  return {
    async parar() {
      ativo = false;
      await Promise.all(lacos);
    },
  };
}
