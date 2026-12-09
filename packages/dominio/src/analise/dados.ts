/**
 * Validador de `pendencia.dados`: só os campos da lista, com o tipo certo. Nunca nome, descrição,
 * CPF ou trecho de XML. O domínio não depende de Zod, então o esquema é escrito à mão.
 */
import { decimalValido } from "./decimal.ts";
import type { DadosDaPendencia } from "./tipos.ts";

const TEXTOS: readonly string[] = [
  "codigoDoMotor",
  "mensagemDoLeiaute",
  "ncm",
  "nbs",
  "cst",
  "cClassTrib",
  "cIndOp",
  "municipioDeclarado",
  "municipioEsperado",
  "localDoMotor",
];
const DECIMAIS: readonly string[] = [
  "aliquotaDeclarada",
  "aliquotaMotor",
  "aliquotaUfDeclarada",
  "aliquotaMunDeclarada",
  "aliquotaUfMotor",
  "aliquotaMunMotor",
  "descontoDoItem",
];
const CAMPOS_DO_TOTAL = ["vBC", "vCBS", "vIBS", "IBSCBSTot"];
const LIMITE_DE_ADMITIDAS = 30;
const LIMITE_DE_ITENS = 50;
const LIMITE_DE_TEXTO = 300;
const LIMITE_DE_COMPONENTES = 20;

export const CAMPOS_DE_DADOS: readonly string[] = [
  ...TEXTOS,
  ...DECIMAIS,
  "admitidas",
  "campoDoTotal",
  "componentes",
  "itensAfetados",
];

export type ResultadoDaValidacao = { ok: true } | { ok: false; campo: string };

function textoCurto(v: unknown, max = LIMITE_DE_TEXTO): boolean {
  return typeof v === "string" && v.length <= max;
}

export function validarDados(dados: unknown): ResultadoDaValidacao {
  if (typeof dados !== "object" || dados === null || Array.isArray(dados)) {
    return { ok: false, campo: "dados" };
  }
  for (const [campo, valor] of Object.entries(dados as Record<string, unknown>)) {
    if (valor === undefined) continue;
    if (!CAMPOS_DE_DADOS.includes(campo)) return { ok: false, campo };
    let certo = false;
    if (TEXTOS.includes(campo)) certo = textoCurto(valor);
    else if (DECIMAIS.includes(campo)) certo = typeof valor === "string" && decimalValido(valor);
    else if (campo === "campoDoTotal")
      certo = typeof valor === "string" && CAMPOS_DO_TOTAL.includes(valor);
    else if (campo === "admitidas")
      certo =
        Array.isArray(valor) &&
        valor.length <= LIMITE_DE_ADMITIDAS &&
        valor.every((x) => textoCurto(x, 80));
    else if (campo === "componentes")
      certo =
        Array.isArray(valor) &&
        valor.length <= LIMITE_DE_COMPONENTES &&
        valor.every((x) => textoCurto(x, 20));
    else if (campo === "itensAfetados")
      certo =
        Array.isArray(valor) &&
        valor.length <= LIMITE_DE_ITENS &&
        valor.every((x) => Number.isInteger(x) && (x as number) >= 0);
    if (!certo) return { ok: false, campo };
  }
  return { ok: true };
}

/** Descarta chaves sem valor; `validarDados` recusa o que sobrar fora da lista. */
export function dadosLimpos(dados: DadosDaPendencia): DadosDaPendencia {
  const limpo: Record<string, unknown> = {};
  for (const [campo, valor] of Object.entries(dados)) if (valor !== undefined) limpo[campo] = valor;
  return limpo as DadosDaPendencia;
}
