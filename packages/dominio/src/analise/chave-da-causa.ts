/**
 * Chave da causa (spec 004): só códigos e alíquotas, nunca valor em reais, nome ou texto livre.
 * Só os caracteres `A-Z a-z 0-9 / . , _ : > -`, no máximo 200.
 */
import { normalizar } from "./decimal.ts";
import type { Decimal } from "../motor/index.ts";
import type { CodigoDePendencia } from "./tipos.ts";

export const TAMANHO_MAXIMO_DA_CHAVE = 200;
const PERMITIDOS = /^[A-Za-z0-9/.,_:>-]{1,200}$/;

export type QuemDeclarou = "prestador" | "tomador" | "prestacao" | "outro";

export type ContextoDaChave = {
  modelo: "nfe" | "nfce" | "nfse";
  /** NCM ou NBS do item. */
  ncmOuNbs?: string | null;
  cst?: string | null;
  cClassTrib?: string | null;
  cIndOp?: string | null;
  nbs?: string | null;
  quemDeclarou?: QuemDeclarou;
  /** Componentes com valor no item (`vDesc`, `vFrete`...). */
  componentes?: string[];
  declaradas?: { uf: Decimal | null; mun: Decimal | null };
  doMotor?: { uf: Decimal | null; mun: Decimal | null };
  aliquotaDeclarada?: Decimal | null;
  aliquotaDoMotor?: Decimal | null;
  campo?: string;
};

export function chaveValida(chave: string): boolean {
  return PERMITIDOS.test(chave);
}

function limpar(texto: string | null | undefined): string {
  const limpo = (texto ?? "").replace(/[^A-Za-z0-9/.,_:>-]/g, "_");
  return limpo.length > 0 ? limpo : "-";
}

function aliquota(valor: Decimal | null | undefined): string {
  if (valor === null || valor === undefined) return "-";
  try {
    return normalizar(valor);
  } catch {
    return "-";
  }
}

function par(p: { uf: Decimal | null; mun: Decimal | null } | undefined): string {
  return `${aliquota(p?.uf)},${aliquota(p?.mun)}`;
}

export function chaveDaCausa(codigo: CodigoDePendencia, c: ContextoDaChave): string {
  let chave: string;
  switch (codigo) {
    case "xml_fora_do_leiaute":
    case "desconto_fora_da_base":
      chave = limpar(c.modelo);
      break;
    case "grupo_ibscbs_ausente":
      chave = `${limpar(c.modelo)}/${limpar(c.ncmOuNbs)}`;
      break;
    case "classificacao_incompativel":
      chave = `${limpar(c.cst)}/${limpar(c.cClassTrib)}/${limpar(c.ncmOuNbs)}`;
      break;
    case "indicador_incompativel":
      chave = `${limpar(c.cIndOp)}/${limpar(c.nbs)}`;
      break;
    case "local_incidencia_diferente":
      chave = `${limpar(c.cIndOp)}/${limpar(c.quemDeclarou ?? "outro")}`;
      break;
    case "base_diferente": {
      const lista = [...new Set(c.componentes ?? [])].sort().join(",");
      chave = `${limpar(c.modelo)}/${limpar(lista === "" ? "-" : lista)}`;
      break;
    }
    case "ibs_esfera_errada":
      chave = `${par(c.declaradas)}>${par(c.doMotor)}`;
      break;
    case "ibs_diferente":
      chave = `${par(c.declaradas)}>${par(c.doMotor)}/${limpar(c.cClassTrib)}`;
      break;
    case "cbs_diferente":
      chave = `${aliquota(c.aliquotaDeclarada)}>${aliquota(c.aliquotaDoMotor)}/${limpar(c.cClassTrib)}`;
      break;
    case "arredondamento_um_centavo":
    case "total_nao_fecha":
      chave = `${limpar(c.campo)}/${limpar(c.modelo)}`;
      break;
  }
  return chave.slice(0, TAMANHO_MAXIMO_DA_CHAVE);
}
