import type { Severidade } from "@conforma/dominio/analise";
import type { Papel } from "@/shared/contratos/v1";

/** Dono e analista escrevem; `leitura` só lê. A API continua a barrar (403). */
export function podeEscrever(papel: Papel | undefined | null): boolean {
  return papel === "dono" || papel === "analista";
}

/**
 * Quem pode ignorar. Hoje dono e analista, para qualquer gravidade (decisão 16 da spec 005);
 * se a 004 passar a limitar o que bloqueia ao dono, é só esta linha.
 */
export function podeIgnorar(papel: Papel | undefined | null, severidade: Severidade): boolean {
  void severidade;
  return podeEscrever(papel);
}

export const RAZAO_DA_CONTA_SOMENTE_LEITURA =
  "A conta está só para leitura. Veja o motivo em Configurações, na aba Plano.";
export const TEXTO_DE_LEITURA = "O seu acesso é só de leitura.";
