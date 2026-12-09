/** Escrita de CSV para o Excel em português: ponto e vírgula, CRLF e proteção contra fórmula. */

/** UTF-8 com BOM só no começo do arquivo, para o Excel reconhecer os acentos. */
export const INICIO_DO_CSV = "﻿";
export const FIM_DE_LINHA = "\r\n";
const SEPARADOR = ";";

const COMECA_FORMULA = new Set(["=", "+", "-", "@", "\t", "\r"]);
const PEDE_ASPAS = /[;"\r\n]/;
const NUMERO_FORMATADO = /^-?\d+(,\d+)?$/;

/** Número que o próprio sistema formatou ("1234,56"). Não passa pela proteção de fórmula. */
export type Numero = { readonly numero: string };
export type Celula = string | null | Numero;

export function numero(texto: string): Numero {
  if (!NUMERO_FORMATADO.test(texto)) throw new Error("número fora do formato da planilha");
  return { numero: texto };
}

/**
 * Texto de uma célula. Quem começa com `=`, `+`, `-`, `@`, tab ou CR ganha um apóstrofo na frente
 * (o Excel não executa); quem tem `;`, aspas ou quebra de linha vai entre aspas, com as aspas dobradas.
 */
export function celulaDeTexto(valor: string): string {
  const protegido = valor !== "" && COMECA_FORMULA.has(valor[0]!) ? `'${valor}` : valor;
  return PEDE_ASPAS.test(protegido) ? `"${protegido.replaceAll('"', '""')}"` : protegido;
}

function celula(c: Celula): string {
  if (c === null) return "";
  return typeof c === "string" ? celulaDeTexto(c) : c.numero;
}

export function linhaCsv(celulas: readonly Celula[]): string {
  return celulas.map(celula).join(SEPARADOR) + FIM_DE_LINHA;
}
