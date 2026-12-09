export type RegimeCliente = "regular" | "simples" | "mei";

export type DadosCnpj = {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  uf: string | null;
  municipioIbge: string | null;
  situacaoCadastral: string | null;
  simples: boolean | null;
  mei: boolean | null;
  fonte: string;
  consultadoEm: string;
};

export interface ConsultaCnpj {
  consultar(cnpj: string): Promise<DadosCnpj | null>;
}

const FORMATO = /^[0-9A-Z]{12}[0-9]{2}$/;
const PESOS_PRIMEIRO = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_SEGUNDO = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

export function normalizarCnpj(texto: string): string | null {
  const limpo = texto.replace(/[\s./-]/g, "").toUpperCase();
  return FORMATO.test(limpo) ? limpo : null;
}

// IN RFB 2.229/2024: cada caractere vale o código ASCII menos 48, então "0".."9" seguem valendo 0..9
// e "A".."Z" valem 17..42. O cálculo do módulo 11 é o mesmo do CNPJ numérico.
function digito(base: string, pesos: number[]): number {
  let soma = 0;
  for (let i = 0; i < pesos.length; i++) {
    soma += (base.charCodeAt(i) - 48) * (pesos[i] ?? 0);
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

export function cnpjValido(cnpj: string): boolean {
  const n = normalizarCnpj(cnpj);
  if (!n || /^(.)\1{13}$/.test(n)) return false;
  const primeiro = digito(n.slice(0, 12), PESOS_PRIMEIRO);
  const segundo = digito(n.slice(0, 12) + primeiro, PESOS_SEGUNDO);
  return n.endsWith(`${primeiro}${segundo}`);
}

export function formatarCnpj(cnpj: string): string {
  const n = normalizarCnpj(cnpj);
  if (!n) return cnpj;
  return `${n.slice(0, 2)}.${n.slice(2, 5)}.${n.slice(5, 8)}/${n.slice(8, 12)}-${n.slice(12)}`;
}

export function regimeDoCadastro(d: {
  simples: boolean | null;
  mei: boolean | null;
}): RegimeCliente | null {
  if (d.mei) return "mei";
  if (d.simples === true) return "simples";
  if (d.simples === false) return "regular";
  return null;
}
