/**
 * Aritmética de decimais em inteiros (`BigInt`), sem passar por `number`. O texto do motor e o da
 * nota têm escalas diferentes ("0.90" e "0.9000"), então toda comparação usa a escala comum.
 */
import type { Decimal } from "../motor/index.ts";

export const ESCALA = 6;
const POTENCIA = 10n ** BigInt(ESCALA);
/** Um centavo na escala de seis casas. */
export const UM_CENTAVO_ESCALADO = POTENCIA / 100n;
const FORMATO = /^(-?)(\d+)(?:\.(\d+))?$/;

/** Texto decimal para inteiro na escala de seis casas. Casas além da sexta arredondam para o par. */
export function escalar(valor: Decimal): bigint {
  const partes = FORMATO.exec(valor.trim());
  if (!partes) throw new RangeError("decimal_invalido");
  const [, sinal, inteira, fracao = ""] = partes;
  const base = BigInt((inteira ?? "0") + fracao.slice(0, ESCALA).padEnd(ESCALA, "0"));
  let total = base;
  const resto = fracao.slice(ESCALA);
  if (resto.length > 0) {
    const metade = "5" + "0".repeat(resto.length - 1);
    if (resto > metade || (resto === metade && base % 2n === 1n)) total += 1n;
  }
  return sinal === "-" ? -total : total;
}

export function decimalValido(valor: string): boolean {
  return FORMATO.test(valor.trim());
}

export function comparar(a: Decimal, b: Decimal): -1 | 0 | 1 {
  const x = escalar(a);
  const y = escalar(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

export function iguais(a: Decimal | null, b: Decimal | null): boolean {
  if (a === null || b === null) return a === b;
  return escalar(a) === escalar(b);
}

/** Soma de qualquer escala; o texto sai com o mínimo de duas casas. */
export function somar(valores: (Decimal | null)[]): Decimal {
  let total = 0n;
  for (const v of valores) if (v !== null) total += escalar(v);
  return deEscalado(total);
}

export function subtrairEscalado(a: Decimal | null, b: Decimal | null): bigint {
  return (a === null ? 0n : escalar(a)) - (b === null ? 0n : escalar(b));
}

export function absoluto(n: bigint): bigint {
  return n < 0n ? -n : n;
}

/** Valor absoluto da diferença, em centavos (meio centavo arredonda para cima). */
export function diferencaEmCentavos(a: Decimal | null, b: Decimal | null): bigint {
  const diferenca = absoluto(subtrairEscalado(a, b));
  return (diferenca + UM_CENTAVO_ESCALADO / 2n) / UM_CENTAVO_ESCALADO;
}

/** A diferença é exatamente de um centavo, sem arredondar. */
export function difereDeUmCentavo(a: Decimal | null, b: Decimal | null): boolean {
  return absoluto(subtrairEscalado(a, b)) === UM_CENTAVO_ESCALADO;
}

export function emCentavos(valor: Decimal): bigint {
  const escalado = escalar(valor);
  const sinal = escalado < 0n ? -1n : 1n;
  return (sinal * (absoluto(escalado) + UM_CENTAVO_ESCALADO / 2n)) / UM_CENTAVO_ESCALADO;
}

export function deCentavos(centavos: bigint): Decimal {
  const sinal = centavos < 0n ? "-" : "";
  const digitos = absoluto(centavos).toString().padStart(3, "0");
  return `${sinal}${digitos.slice(0, -2)}.${digitos.slice(-2)}`;
}

/** Inteiro da escala de seis casas para texto, sem zeros à direita além de duas casas. */
export function deEscalado(valor: bigint): Decimal {
  const sinal = valor < 0n ? "-" : "";
  const digitos = absoluto(valor)
    .toString()
    .padStart(ESCALA + 1, "0");
  const inteira = digitos.slice(0, -ESCALA);
  const fracao = digitos.slice(-ESCALA).replace(/0+$/, "").padEnd(2, "0");
  return `${sinal}${inteira}.${fracao}`;
}

/** "0.9000" e "0.90" viram "0.90": a mesma alíquota tem o mesmo texto na chave da causa. */
export function normalizar(valor: Decimal): Decimal {
  return deEscalado(escalar(valor));
}

/** Arredonda para duas casas (meio para o par), como o `quantize` do Decimal na prova. */
export function arredondarParaCentavos(valor: Decimal): Decimal {
  const escalado = escalar(valor);
  const sinal = escalado < 0n ? -1n : 1n;
  const abs = absoluto(escalado);
  const quociente = abs / UM_CENTAVO_ESCALADO;
  const resto = abs % UM_CENTAVO_ESCALADO;
  const metade = UM_CENTAVO_ESCALADO / 2n;
  const sobe = resto > metade || (resto === metade && quociente % 2n === 1n);
  return deCentavos(sinal * (quociente + (sobe ? 1n : 0n)));
}

function agrupar(inteira: string): string {
  return inteira.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** "1234.5" vira "R$ 1.234,50". */
export function formatarReais(valor: Decimal): string {
  const centavos = emCentavos(valor);
  const sinal = centavos < 0n ? "-" : "";
  const digitos = absoluto(centavos).toString().padStart(3, "0");
  return `${sinal}R$ ${agrupar(digitos.slice(0, -2))},${digitos.slice(-2)}`;
}

/** "0.9" vira "0,90%"; mantém até quatro casas quando a alíquota as tem. */
export function formatarPercentual(valor: Decimal): string {
  const texto = normalizar(valor);
  const [inteira = "0", fracao = "00"] = texto.split(".");
  const util = fracao.replace(/0+$/, "").padEnd(2, "0").slice(0, 4);
  return `${inteira},${util}%`;
}
