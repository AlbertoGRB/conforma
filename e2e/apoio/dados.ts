import { randomInt, randomUUID } from "node:crypto";

export const SENHA_FORTE = "senha-de-teste-2026";
/** Senha fictícia dos usuários do seed (supabase/seed.sql), válida só no banco local. */
export const SENHA_DO_SEED = "aurora-local-2026";
export const TOKEN_DE_TESTE_DO_TURNSTILE = "XXXX.DUMMY.TOKEN.XXXX";

function digito(numeros: number[], pesos: number[]): number {
  const soma = numeros.reduce((total, n, i) => total + n * pesos[i]!, 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** CNPJ fictício com dígito verificador certo. A raiz começa em 7 para nunca bater com os do seed. */
export function gerarCnpj(): string {
  const base = [7, ...Array.from({ length: 7 }, () => randomInt(0, 10)), 0, 0, 0, 1];
  const d1 = digito(base, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = digito([...base, d1], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return [...base, d1, d2].join("");
}

/** O mesmo CNPJ com o último dígito trocado: o dígito verificador deixa de bater. */
export function comDigitoErrado(cnpj: string): string {
  const ultimo = Number(cnpj.at(-1));
  return `${cnpj.slice(0, -1)}${(ultimo + 1) % 10}`;
}

export function mascarar(cnpj: string): string {
  return cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
}

export function emailUnico(prefixo: string): string {
  return `${prefixo}-${randomUUID().slice(0, 8)}@e2e.test`;
}

/** IP inventado por contexto: os limites por IP do servidor não somam entre testes. */
export function ipUnico(): string {
  return `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`;
}

export type PessoaDoSeed = "dono" | "leitura";
/** Sessões guardadas por `preparar-sessoes.ts` (fora do git). */
export const ESTADO_DO_SEED: Record<PessoaDoSeed, string> = {
  dono: "e2e/.auth/dono.json",
  leitura: "e2e/.auth/leitura.json",
};
