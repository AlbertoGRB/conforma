export const TAMANHO_MINIMO_DA_BUSCA = 2;
/** Os mesmos tetos da função `buscar_classificacoes` no banco: passou deles, nem chega lá. */
export const MAXIMO_DE_DIGITOS_DA_BUSCA = 20;
export const MAXIMO_DE_PALAVRAS_DA_BUSCA = 10;
export const MAXIMO_DE_CARACTERES_POR_PALAVRA = 40;

export type Busca =
  /** Só dígitos (com ponto, traço ou barra): cClassTrib, CST, NCM ou NBS, por prefixo. */
  { tipo: "numero"; digitos: string } | { tipo: "texto"; palavras: string[] };

export type MotivoDaRecusaDaBusca = "curta" | "longa" | "palavras_demais" | "palavra_longa";

export type ResultadoDaInterpretacao =
  { ok: true; busca: Busca } | { ok: false; motivo: MotivoDaRecusaDaBusca };

/** Minúsculas, sem acento e com um espaço só entre as palavras. */
export function normalizarTexto(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Separa código de texto e recusa a busca curta demais ou maior que o banco aceita. */
export function interpretarBusca(entrada: string): ResultadoDaInterpretacao {
  const texto = normalizarTexto(entrada);
  if (/^[\d.\-/\s]+$/.test(texto)) {
    const digitos = texto.replace(/\D/g, "");
    if (digitos.length < TAMANHO_MINIMO_DA_BUSCA) return { ok: false, motivo: "curta" };
    if (digitos.length > MAXIMO_DE_DIGITOS_DA_BUSCA) return { ok: false, motivo: "longa" };
    return { ok: true, busca: { tipo: "numero", digitos } };
  }
  if ([...texto].length < TAMANHO_MINIMO_DA_BUSCA) return { ok: false, motivo: "curta" };
  const palavras = texto.split(" ");
  if (palavras.length > MAXIMO_DE_PALAVRAS_DA_BUSCA)
    return { ok: false, motivo: "palavras_demais" };
  if (palavras.some((p) => [...p].length > MAXIMO_DE_CARACTERES_POR_PALAVRA)) {
    return { ok: false, motivo: "palavra_longa" };
  }
  return { ok: true, busca: { tipo: "texto", palavras } };
}
