import { randomUUID } from "node:crypto";
import type { ErroMotor, NomeMotor } from "@conforma/dominio/motor";
import type { ConfigMotor } from "./config.ts";
import { Semaforo } from "./semaforo.ts";

export interface Dependencias {
  fetch: typeof fetch;
  espera: (ms: number) => Promise<void>;
  agora: () => number;
  registrar: (linha: Record<string, unknown>) => void;
}

export const dependenciasPadrao: Dependencias = {
  fetch: (entrada, init) => fetch(entrada, init),
  espera: (ms) => new Promise((ok) => setTimeout(ok, ms)),
  agora: () => Date.now(),
  registrar: (linha) => console.log(JSON.stringify(linha)),
};

export interface Pedido {
  motor: NomeMotor;
  metodo: "GET" | "POST";
  rota: string; // caminho com query, sem a origem
  corpo?: string;
  tipoConteudo?: string;
}

export type ResultadoHttp =
  | { falha: ErroMotor; conexao: boolean; duracaoMs: number }
  | { falha?: undefined; status: number; texto: string; duracaoMs: number };

const ESPERAS_MS = [200, 800];
const STATUS_REPETIVEIS = new Set([502, 503, 504]);

function ehTimeout(erro: unknown): boolean {
  return erro instanceof Error && (erro.name === "TimeoutError" || erro.name === "AbortError");
}

// Faz a chamada HTTP com timeout, limite de simultâneas e repetição só para falha de rede,
// 502, 503 e 504. Nunca guarda corpo no log: só motor, rota, status, duração e código.
export class Transporte {
  private readonly semaforos: Record<NomeMotor, Semaforo>;
  private readonly config: ConfigMotor;
  private readonly deps: Dependencias;

  constructor(config: ConfigMotor, deps: Dependencias) {
    this.config = config;
    this.deps = deps;
    this.semaforos = {
      "regime-regular": new Semaforo(config.concorrencia),
      "simples-nacional": new Semaforo(config.concorrencia),
    };
  }

  async chamar(pedido: Pedido): Promise<ResultadoHttp> {
    const inicio = performance.now();
    const idRequisicao = randomUUID();
    const resultado = await this.tentar(pedido);
    const duracaoMs = Math.round(performance.now() - inicio);
    const rota = pedido.rota.split("?")[0] ?? pedido.rota;
    this.deps.registrar({
      motor: pedido.motor,
      rota,
      status: resultado.falha ? (resultado.status ?? 0) : resultado.status,
      duracaoMs,
      codigo: resultado.falha ? resultado.falha.codigo : `HTTP_${resultado.status}`,
      idRequisicao,
    });
    return { ...resultado, duracaoMs };
  }

  private async tentar(
    pedido: Pedido,
  ): Promise<
    | { falha: ErroMotor; conexao: boolean; status?: number }
    | { falha?: undefined; status: number; texto: string }
  > {
    const origem =
      pedido.motor === "regime-regular" ? this.config.regimeUrl : this.config.simplesUrl;
    let ultima: { falha: ErroMotor; conexao: boolean; status?: number } | undefined;
    for (let tentativa = 0; tentativa <= ESPERAS_MS.length; tentativa++) {
      if (tentativa > 0) await this.deps.espera(ESPERAS_MS[tentativa - 1] ?? 800);
      try {
        const r = await this.semaforos[pedido.motor].usar(async () => {
          const resposta = await this.deps.fetch(`${origem}${pedido.rota}`, {
            method: pedido.metodo,
            headers: {
              accept: "application/json, application/problem+json",
              ...(pedido.corpo !== undefined
                ? { "content-type": pedido.tipoConteudo ?? "application/json" }
                : {}),
            },
            ...(pedido.corpo !== undefined ? { body: pedido.corpo } : {}),
            signal: AbortSignal.timeout(this.config.timeoutMs),
          });
          return { status: resposta.status, texto: await resposta.text() };
        });
        // Só 502, 503 e 504 são indisponibilidade; qualquer outro status volta ao adaptador,
        // que decide (um 500 é defeito do motor, não falta de motor).
        if (!STATUS_REPETIVEIS.has(r.status)) return r;
        ultima = {
          falha: {
            tipo: "INDISPONIVEL",
            codigo: `MOTOR_HTTP_${r.status}`,
            mensagem: `O motor respondeu HTTP ${r.status}.`,
          },
          conexao: false,
          status: r.status,
        };
      } catch (erro) {
        if (ehTimeout(erro)) {
          // Timeout não é repetido: o motor está lento, e repetir só piora a fila.
          return {
            falha: {
              tipo: "INDISPONIVEL",
              codigo: "MOTOR_TIMEOUT",
              mensagem: `O motor não respondeu em ${this.config.timeoutMs} ms.`,
            },
            conexao: true,
          };
        }
        ultima = {
          falha: {
            tipo: "INDISPONIVEL",
            codigo: "MOTOR_INDISPONIVEL",
            mensagem: "Não foi possível falar com o motor.",
          },
          conexao: true,
        };
      }
    }
    return (
      ultima ?? {
        falha: {
          tipo: "INDISPONIVEL",
          codigo: "MOTOR_INDISPONIVEL",
          mensagem: "Motor indisponível.",
        },
        conexao: true,
      }
    );
  }
}
