/** Formatos da planilha: número com vírgula, data de Brasília e o que o Excel não pode estragar. */

const BRASILIA = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function partesDeBrasilia(iso: string) {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) throw new Error("data inválida");
  const p = Object.fromEntries(BRASILIA.formatToParts(data).map((x) => [x.type, x.value]));
  return { ano: p.year!, mes: p.month!, dia: p.day!, hora: p.hour!, minuto: p.minute! };
}

/** "dd/MM/yyyy". Data pura passa direto; instante vira a data de Brasília. */
export function formatarDataDoCsv(iso: string): string {
  const pura = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (pura) return `${pura[3]}/${pura[2]}/${pura[1]}`;
  const p = partesDeBrasilia(iso);
  return `${p.dia}/${p.mes}/${p.ano}`;
}

/** "dd/MM/yyyy HH:mm", horário de Brasília. */
export function formatarDataEHoraDoCsv(iso: string): string {
  const p = partesDeBrasilia(iso);
  return `${p.dia}/${p.mes}/${p.ano} ${p.hora}:${p.minuto}`;
}

/** Decimal em texto ("1234.56") para "1234,56": sem milhar e sem passar por ponto flutuante. */
export function formatarNumero(decimal: string): string {
  const partes = /^(-?)(\d+)(?:\.(\d+))?$/.exec(decimal.trim());
  if (!partes) throw new Error("número decimal inválido");
  const [, sinal = "", inteiro = "0", fracao] = partes;
  return `${sinal}${inteiro}${fracao ? `,${fracao}` : ""}`;
}

/** Centavos inteiros para reais com duas casas ("123456" vira "1234,56"). */
export function formatarCentavos(centavos: number | bigint | string): string {
  const texto = typeof centavos === "number" ? String(Math.trunc(centavos)) : String(centavos);
  if (!/^-?\d+$/.test(texto)) throw new Error("centavos inválidos");
  const total = BigInt(texto);
  const negativo = total < 0n;
  const absoluto = negativo ? -total : total;
  const reais = absoluto / 100n;
  const resto = (absoluto % 100n).toString().padStart(2, "0");
  return `${negativo ? "-" : ""}${reais},${resto}`;
}

/** 44 dígitos em grupos de 4: texto que o Excel não transforma em notação científica. */
export function formatarChaveDeAcesso(chave: string): string {
  return /^\d{44}$/.test(chave) ? chave.replace(/(\d{4})(?=\d)/g, "$1 ") : chave;
}

export function formatarCnpjDoCsv(cnpj: string): string {
  const m = /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/.exec(cnpj);
  return m ? `${m[1]}.${m[2]}.${m[3]}/${m[4]}-${m[5]}` : cnpj;
}

const CPF = /(?<![\d./-])\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;
export const CPF_MASCARADO = "***.***.***-**";

/**
 * Troca por `***.***.***-**` o CPF que aparecer no texto, com ou sem pontuação. CNPJ (14 dígitos ou
 * com pontuação) e número comum ficam como estão. A razão social de MEI e de empresário individual
 * termina em CPF (spec 007, `nomeDoClienteEhDePessoa`); aqui a máscara vale para qualquer texto de nome.
 */
export function mascararCpf(texto: string): string {
  return texto.replace(CPF, CPF_MASCARADO);
}
