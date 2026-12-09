/** Redação de log comum ao web e ao worker: nenhuma linha leva dado pessoal. */
const APAGADO = "[apagado]";

const CHAVE_PROIBIDA =
  /cpf|cnpj|e_?mail|telefone|celular|fone|nome|xml|senha|password|token|cookie|authorization|secret/i;
const CHAVE_DE_ID = /(^|[a-z])id(requisicao)?$/i;

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
const TELEFONE = /\+?\d(?:[\s().-]?\d){9,}/g;

function limparTexto(texto: string): string {
  return texto.replace(EMAIL, APAGADO).replace(CPF, APAGADO).replace(TELEFONE, APAGADO);
}

function redigirValor(valor: unknown, chave: string, vistos: WeakSet<object>): unknown {
  if (CHAVE_PROIBIDA.test(chave)) return APAGADO;
  if (typeof valor === "string") return CHAVE_DE_ID.test(chave) ? valor : limparTexto(valor);
  if (valor === null || typeof valor !== "object") return valor;
  if (vistos.has(valor)) return "[ciclo]";
  vistos.add(valor);
  if (Array.isArray(valor)) return valor.map((item) => redigirValor(item, chave, vistos));
  return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, redigirValor(v, k, vistos)]));
}

/** Apaga as chaves de dado pessoal e também e-mail, CPF e telefone que apareçam dentro de um texto. */
export function redigir(entrada: Record<string, unknown>): Record<string, unknown> {
  return redigirValor(entrada, "", new WeakSet()) as Record<string, unknown>;
}

export function serializarLog(entrada: Record<string, unknown>): string {
  return JSON.stringify(redigir(entrada));
}
