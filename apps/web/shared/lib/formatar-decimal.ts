const SEM_VALOR = "Não informado";

type Partes = { negativo: boolean; inteiro: string; fracao: string };

function partir(valor: string): Partes {
  const negativo = valor.startsWith("-");
  const [inteiro = "0", fracao = ""] = valor.replace(/^[-+]/, "").split(".");
  return { negativo, inteiro: inteiro.replace(/^0+(?=\d)/, "") || "0", fracao };
}

function comMilhares(inteiro: string): string {
  return inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Arredonda por inteiros (BigInt) para `casas` casas, meio para cima. */
function arredondar(
  { inteiro, fracao }: Partes,
  casas: number,
): { inteiro: string; fracao: string } {
  if (fracao.length <= casas) return { inteiro, fracao: fracao.padEnd(casas, "0") };
  const base =
    BigInt(inteiro + fracao.slice(0, casas)) + (fracao.charCodeAt(casas) >= 53 ? 1n : 0n);
  const texto = base.toString().padStart(casas + 1, "0");
  return {
    inteiro: texto.slice(0, texto.length - casas),
    fracao: texto.slice(texto.length - casas),
  };
}

function formatar(valor: string, casas: number): { negativo: boolean; texto: string } {
  const partes = partir(valor);
  const r = arredondar(partes, casas);
  const texto = casas > 0 ? `${comMilhares(r.inteiro)},${r.fracao}` : comMilhares(r.inteiro);
  return { negativo: partes.negativo && /[1-9]/.test(r.inteiro + r.fracao), texto };
}

/** "1234.56" vira "R$ 1.234,56". Dinheiro nunca passa por `number`. */
export function formatarReais(valor: string | null): string {
  if (valor === null) return SEM_VALOR;
  const { negativo, texto } = formatar(valor, 2);
  return `${negativo ? "-" : ""}R$ ${texto}`;
}

/** Igual a `formatarReais`, sem o símbolo (para tabela cuja legenda já diz "valores em R$"). */
export function formatarNumero(valor: string | null): string {
  if (valor === null) return SEM_VALOR;
  const { negativo, texto } = formatar(valor, 2);
  return `${negativo ? "-" : ""}${texto}`;
}

/** "0.90" vira "0,90%". */
export function formatarPercentual(valor: string | null): string {
  if (valor === null) return SEM_VALOR;
  const { texto } = formatar(valor, Math.max(2, partir(valor).fracao.length));
  return `${texto}%`;
}

function normalizar(valor: string): string {
  const { negativo, inteiro, fracao } = partir(valor);
  const f = fracao.replace(/0+$/, "");
  const zero = inteiro === "0" && f === "";
  return `${negativo && !zero ? "-" : ""}${inteiro}${f ? `.${f}` : ""}`;
}

/** Dois decimais em texto são diferentes? Ausente contra presente é diferente; ausente nos dois, não. */
export function decimaisDiferem(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a !== b;
  return normalizar(a) !== normalizar(b);
}
