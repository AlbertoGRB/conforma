import type {
  Calculo,
  Decimal,
  ErroMotor,
  EstadoItem,
  ItemCalculado,
  Tributo,
} from "@conforma/dominio/motor";
import { mensagemGeral } from "./mensagem-motor.ts";
import { ESTADOS, respostaRegime, respostaSimples } from "./schemas.ts";
import type { z } from "zod";

const ZERO: Decimal = "0.00";

export class ErroContrato extends Error {
  readonly detalhe: string;
  constructor(detalhe: string) {
    super(detalhe);
    this.detalhe = detalhe;
  }
}

// Só o caminho do campo e o motivo: o valor recusado nunca entra na mensagem.
export function descreverFalhaDeSchema(erro: z.ZodError): string {
  const primeira = erro.issues[0];
  if (!primeira) return "resposta fora do contrato";
  const caminho = primeira.path.map(String).join(".") || "(raiz)";
  const extra =
    primeira.code === "unrecognized_keys" ? ` (campo novo: ${primeira.keys.join(", ")})` : "";
  return `${caminho}: ${primeira.code}${extra}`;
}

export function ponteiroParaCampo(ponteiro: string | undefined): string | undefined {
  if (!ponteiro) return undefined;
  const partes = ponteiro.replace(/^#\/?/, "").split("/").filter(Boolean);
  const ultima = partes[partes.length - 1];
  if (!ultima) return undefined;
  return /^-?\d+$/.test(ultima) ? ponteiro : ultima;
}

export function erroDoItem(
  e: { code: string; title: string; detail?: string | undefined; pointer?: string | undefined },
  item?: number,
): ErroMotor {
  const erro: ErroMotor = {
    tipo: "NEGOCIO",
    codigo: e.code,
    mensagem: mensagemGeral(e.detail ?? e.title),
  };
  if (item !== undefined) erro.item = item;
  const campo = ponteiroParaCampo(e.pointer);
  if (campo !== undefined) erro.campo = campo;
  return erro;
}

function estadoValido(estado: string): EstadoItem {
  if (!(ESTADOS as readonly string[]).includes(estado)) {
    throw new ErroContrato(`estadoItem: estado desconhecido (${estado.slice(0, 40)})`);
  }
  return estado as EstadoItem;
}

function exigeCalculo(estado: EstadoItem, existe: boolean, numero: number) {
  if ((estado === "CALCULADO" || estado === "CALCULO_SIMULADO") && !existe) {
    throw new ErroContrato(`objetos.${numero}.tribCalc: item calculado sem tributos`);
  }
}

type Regime = z.infer<typeof respostaRegime>;
type Simples = z.infer<typeof respostaSimples>;

function tributoRegime(
  grupo: { gRed?: { pAliqEfet: string } | undefined } & Record<string, unknown>,
  aliquota: string,
  valor: string,
): Tributo {
  return { aliquota, aliquotaEfetiva: grupo.gRed?.pAliqEfet ?? aliquota, valor };
}

// Soma em inteiros (BigInt) na maior escala das duas parcelas: dinheiro nunca passa por number.
export function somarDecimais(a: Decimal, b: Decimal): Decimal {
  const casas = (x: string) => x.split(".")[1]?.length ?? 0;
  const escala = Math.max(casas(a), casas(b));
  const inteiro = (x: string) => {
    const negativo = x.startsWith("-");
    const [parte, frac = ""] = x.replace("-", "").split(".");
    const n = BigInt(parte + frac.padEnd(escala, "0"));
    return negativo ? -n : n;
  };
  const soma = inteiro(a) + inteiro(b);
  const sinal = soma < 0n ? "-" : "";
  const digitos = (soma < 0n ? -soma : soma).toString().padStart(escala + 1, "0");
  if (escala === 0) return sinal + digitos;
  return `${sinal}${digitos.slice(0, -escala)}.${digitos.slice(-escala)}`;
}

function somarTributos(a: Tributo, b: Tributo): Tributo {
  return {
    aliquota: somarDecimais(a.aliquota, b.aliquota),
    aliquotaEfetiva: somarDecimais(a.aliquotaEfetiva, b.aliquotaEfetiva),
    valor: somarDecimais(a.valor, b.valor),
  };
}

export function mapearRegime(dados: Regime, bruto: unknown): Calculo {
  const itens: ItemCalculado[] = dados.objetos.map((o) => {
    const estado = estadoValido(o.estadoItem);
    exigeCalculo(estado, o.tribCalc !== undefined, o.nObj);
    const item: ItemCalculado = {
      numero: o.nObj,
      estado,
      erros: (o.erros ?? []).map((e) => erroDoItem(e, o.nObj)),
    };
    const ibscbs = o.tribCalc?.IBSCBS;
    if (ibscbs) {
      item.cst = ibscbs.CST;
      item.cClassTrib = ibscbs.cClassTrib;
      const g = ibscbs.gIBSCBS;
      if (g) {
        item.baseCalculo = g.vBC;
        if (g.gIBSUF) item.ibsUf = tributoRegime(g.gIBSUF, g.gIBSUF.pIBSUF, g.gIBSUF.vIBSUF);
        if (g.gIBSMun) item.ibsMun = tributoRegime(g.gIBSMun, g.gIBSMun.pIBSMun, g.gIBSMun.vIBSMun);
        if (g.gCBS) item.cbs = tributoRegime(g.gCBS, g.gCBS.pCBS, g.gCBS.vCBS);
        if (item.ibsUf && item.ibsMun) item.ibs = somarTributos(item.ibsUf, item.ibsMun);
      }
    }
    if (o.tribCalc?.IS) item.impostoSeletivo = { valor: o.tribCalc.IS.vIS };
    return item;
  });

  // O motor soma só os itens calculados e omite o total quando nenhum calculou. Total ausente
  // vale "0.00" porque nada foi somado, e não porque o motor tenha devolvido zero.
  const t = dados.total?.tribCalc;
  const totais = {
    baseCalculo: t?.IBSCBSTot?.vBCIBSCBS ?? ZERO,
    ibsUf: t?.IBSCBSTot?.gIBS.gIBSUF.vIBSUF ?? ZERO,
    ibsMun: t?.IBSCBSTot?.gIBS.gIBSMun.vIBSMun ?? ZERO,
    ibs: t?.IBSCBSTot?.gIBS.vIBS ?? ZERO,
    cbs: t?.IBSCBSTot?.gCBS.vCBS ?? ZERO,
    impostoSeletivo: t?.ISTot?.vIS ?? ZERO,
  };
  return { itens, totais, erros: [], bruto };
}

// O Simples devolve um IBS só, sem divisão entre UF e município: os campos ibsUf e ibsMun
// do total ficam em "0.00" (não existem no Simples) e o IBS vai em `ibs`, no total e no item (ibsUf e ibsMun do item
// ficam ausentes, pois o motor não os calcula).
export function mapearSimples(dados: Simples, bruto: unknown): Calculo {
  const itens: ItemCalculado[] = dados.objetos.map((o) => {
    const estado = estadoValido(o.estadoItem);
    exigeCalculo(estado, o.tribCalc !== undefined, o.nObj);
    const erros = (o.erros ?? []).map((e) => erroDoItem(e, o.nObj));
    if (o.motivoEstado) {
      erros.push({
        tipo: "NEGOCIO",
        codigo: o.motivoEstado.codigo,
        mensagem: mensagemGeral(o.motivoEstado.descricao),
        item: o.nObj,
      });
    }
    if (estado === "NAO_CALCULADO" && erros.length === 0) {
      throw new ErroContrato(`objetos.${o.nObj}.motivoEstado: NAO_CALCULADO sem motivo`);
    }
    const item: ItemCalculado = { numero: o.nObj, estado, erros };
    const t = o.tribCalc;
    const caminho = `objetos.${o.nObj}.tribCalc`;
    const calculado = estado === "CALCULADO";
    if (calculado && t?.vBC === undefined) {
      throw new ErroContrato(`${caminho}.vBC: item calculado sem base de cálculo`);
    }
    if (t?.vBC !== undefined) item.baseCalculo = t.vBC;
    // O IBS é opcional (o CRT 2 não o tem), mas nunca pela metade.
    const temIbs = t?.pIBSSN !== undefined || t?.vIBSSN !== undefined;
    if (temIbs && (t?.pIBSSN === undefined || t.vIBSSN === undefined)) {
      throw new ErroContrato(`${caminho}.pIBSSN/vIBSSN: par incompleto`);
    }
    if (t?.pIBSSN !== undefined && t.vIBSSN !== undefined) {
      item.ibs = { aliquota: t.pIBSSN, aliquotaEfetiva: t.pIBSSN, valor: t.vIBSSN };
    }
    const temCbs = t?.pCBSSN !== undefined || t?.vCBSSN !== undefined;
    if ((calculado || temCbs) && (t?.pCBSSN === undefined || t.vCBSSN === undefined)) {
      throw new ErroContrato(`${caminho}.pCBSSN/vCBSSN: par ausente ou incompleto`);
    }
    if (t?.pCBSSN !== undefined && t.vCBSSN !== undefined) {
      item.cbs = { aliquota: t.pCBSSN, aliquotaEfetiva: t.pCBSSN, valor: t.vCBSSN };
    }
    if (t?.IS) item.impostoSeletivo = { valor: t.IS.valor };
    return item;
  });

  // Total ausente é "não se aplica" (null), nunca "0.00". Mas item que calculou o tributo com
  // o total sem ele é resposta incoerente: CONTRATO.
  const total = dados.total;
  const exigirTotal = (nome: string, algumItem: boolean, valor: Decimal | undefined) => {
    if (algumItem && valor === undefined) {
      throw new ErroContrato(`total.${nome}: itens com o tributo e total ausente`);
    }
  };
  exigirTotal(
    "vBC",
    itens.some((i) => i.baseCalculo !== undefined),
    total?.vBC,
  );
  exigirTotal(
    "vIBSSNtot",
    itens.some((i) => i.ibs !== undefined),
    total?.vIBSSNtot,
  );
  exigirTotal(
    "vCBSSNtot",
    itens.some((i) => i.cbs !== undefined),
    total?.vCBSSNtot,
  );
  exigirTotal(
    "totalIs",
    itens.some((i) => i.impostoSeletivo !== undefined),
    total?.totalIs,
  );
  const totais = {
    baseCalculo: total?.vBC ?? null,
    ibsUf: ZERO,
    ibsMun: ZERO,
    ibs: total?.vIBSSNtot ?? null,
    cbs: total?.vCBSSNtot ?? null,
    impostoSeletivo: total?.totalIs ?? null,
  };
  return { itens, totais, erros: [], bruto };
}
