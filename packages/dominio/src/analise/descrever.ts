/** Texto da pendência para a tela, em pt-BR, com os valores da nota. O catálogo estático fica em `catalogo.ts`. */
import { CATALOGO } from "./catalogo.ts";
import { formatarPercentual, formatarReais } from "./decimal.ts";
import type { Decimal } from "../motor/index.ts";
import type { CodigoDePendencia, DadosDaPendencia } from "./tipos.ts";

type Entrada = {
  codigo: CodigoDePendencia;
  declarado: Decimal | null;
  motor: Decimal | null;
  unidade: "reais" | "percentual" | null;
  dados: DadosDaPendencia;
};

function valor(v: Decimal | null | undefined, unidade: "reais" | "percentual" | null): string {
  if (v === null || v === undefined) return "sem valor";
  return unidade === "percentual" ? formatarPercentual(v) : formatarReais(v);
}

function lista(itens: (string | number)[] | undefined): string {
  return (itens ?? []).join(", ");
}

function paresDeAliquota(d: DadosDaPendencia): string | null {
  if (d.aliquotaUfDeclarada === undefined && d.aliquotaMunDeclarada === undefined) return null;
  const f = (v: Decimal | undefined) => (v === undefined ? "sem valor" : formatarPercentual(v));
  return (
    `IBS estadual ${f(d.aliquotaUfDeclarada)} e municipal ${f(d.aliquotaMunDeclarada)} na nota; ` +
    `o motor usa ${f(d.aliquotaUfMotor)} e ${f(d.aliquotaMunMotor)}.`
  );
}

function oQueEstaErrado(e: Entrada): string {
  const base = CATALOGO[e.codigo].oQueEstaErrado;
  const d = e.dados;
  switch (e.codigo) {
    case "xml_fora_do_leiaute":
      return d.mensagemDoLeiaute ? `${base} Posição apontada: ${d.mensagemDoLeiaute}` : base;
    case "grupo_ibscbs_ausente":
      return d.itensAfetados && d.itensAfetados.length > 0
        ? `${base} Itens: ${lista(d.itensAfetados)}.`
        : base;
    case "classificacao_incompativel": {
      const combinacao = `CST ${d.cst ?? "ausente"} e cClassTrib ${d.cClassTrib ?? "ausente"}`;
      const onde = d.ncm ? `NCM ${d.ncm}` : d.nbs ? `NBS ${d.nbs}` : "o item";
      const admitidas =
        d.admitidas && d.admitidas.length > 0 ? ` Admitidas: ${lista(d.admitidas)}.` : "";
      return `A combinação ${combinacao} não é aceita para ${onde}.${admitidas}`;
    }
    case "indicador_incompativel":
      return (
        `O indicador de operação ${d.cIndOp ?? "informado"} não serve para o NBS ${d.nbs ?? "do serviço"}.` +
        (d.admitidas && d.admitidas.length > 0 ? ` Válidos: ${lista(d.admitidas)}.` : "")
      );
    case "local_incidencia_diferente":
      return (
        `O IBS foi declarado para o município ${d.municipioDeclarado ?? "informado"}, ` +
        `mas o indicador de operação ${d.cIndOp ?? ""} manda usar ${d.municipioEsperado ?? "outro"}.`
      );
    case "base_diferente":
      return `A base declarada é ${valor(e.declarado, "reais")} e o motor calculou ${valor(e.motor, "reais")}.`;
    case "desconto_fora_da_base":
      return (
        `A base declarada é ${valor(e.declarado, "reais")} e o motor calculou ${valor(e.motor, "reais")}: ` +
        `o desconto de ${valor(d.descontoDoItem, "reais")} não foi abatido.`
      );
    case "ibs_esfera_errada":
      return paresDeAliquota(d) ?? base;
    case "ibs_diferente":
      return (
        paresDeAliquota(d) ??
        `O IBS declarado é ${valor(e.declarado, e.unidade)} e o motor calculou ${valor(e.motor, e.unidade)}.`
      );
    case "cbs_diferente":
      return `A CBS declarada é ${valor(e.declarado, e.unidade)} e o motor calculou ${valor(e.motor, e.unidade)}.`;
    case "arredondamento_um_centavo":
      return `O valor declarado é ${valor(e.declarado, "reais")} e o motor calculou ${valor(e.motor, "reais")}: a diferença é de um centavo.`;
    case "total_nao_fecha":
      return d.campoDoTotal === "vCBS"
        ? `Total de CBS difere da soma dos itens: declarado ${valor(e.declarado, "reais")}, soma ${valor(e.motor, "reais")}.`
        : `O total declarado (${d.campoDoTotal ?? "total"}) é ${valor(e.declarado, "reais")} e a soma dos itens é ${valor(e.motor, "reais")}.`;
  }
}

export function descrever(e: Entrada): {
  titulo: string;
  oQueEstaErrado: string;
  impacto: string;
  orientacao: string;
} {
  const item = CATALOGO[e.codigo];
  return {
    titulo: item.titulo,
    oQueEstaErrado: oQueEstaErrado(e),
    impacto: item.impacto,
    orientacao: item.orientacao,
  };
}
