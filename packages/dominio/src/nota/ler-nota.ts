import { DOMParser } from "@xmldom/xmldom";
import { prepararEntrada } from "./entrada-segura.ts";
import type {
  DadosNfse,
  Decimal,
  GrupoNaoConferido,
  ItemLido,
  Leitura,
  NotaLida,
} from "./tipos.ts";

export const VERSAO_LEITOR = "2.0.0";

type Elemento = NonNullable<ReturnType<DOMParser["parseFromString"]>["documentElement"]>;

const UF_POR_CODIGO: Record<string, string> = {
  "11": "RO",
  "12": "AC",
  "13": "AM",
  "14": "RR",
  "15": "PA",
  "16": "AP",
  "17": "TO",
  "21": "MA",
  "22": "PI",
  "23": "CE",
  "24": "RN",
  "25": "PB",
  "26": "PE",
  "27": "AL",
  "28": "SE",
  "29": "BA",
  "31": "MG",
  "32": "ES",
  "33": "RJ",
  "35": "SP",
  "41": "PR",
  "42": "SC",
  "43": "RS",
  "50": "MS",
  "51": "MT",
  "52": "GO",
  "53": "DF",
};

const NS_NFE = "http://www.portalfiscal.inf.br/nfe";
const NS_NFSE = "http://www.sped.fazenda.gov.br/nfse";
const DATA_COM_FUSO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const NUMERO_DECIMAL = /^-?\d+(?:\.\d+)?$/;
const ZERO = "0.00";

/** Sai do leitor como `fora_do_leiaute`; o motivo é um código fixo, nunca um trecho da nota. */
class Recusa extends Error {
  motivo: string;

  constructor(motivo: string) {
    super(motivo);
    this.motivo = motivo;
  }
}

function filhos(pai: Elemento, nome: string): Elemento[] {
  const lista: Elemento[] = [];
  for (let i = 0; i < pai.childNodes.length; i++) {
    const no = pai.childNodes[i];
    if (no && no.nodeType === 1 && (nome === "*" || (no as Elemento).localName === nome))
      lista.push(no as Elemento);
  }
  return lista;
}

/** Desce por um caminho "a/b/c"; "*" aceita qualquer elemento naquele nível. */
function achar(pai: Elemento | null, caminho: string): Elemento | null {
  let atual = pai;
  for (const nome of caminho.split("/")) {
    if (!atual) return null;
    atual = filhos(atual, nome)[0] ?? null;
  }
  return atual;
}

function texto(pai: Elemento | null, caminho: string): string | null {
  const valor = achar(pai, caminho)?.textContent?.trim();
  return valor ? valor : null;
}

function exigir(valor: string | null, motivo: string): string {
  if (valor === null) throw new Recusa(motivo);
  return valor;
}

function decimal(pai: Elemento | null, caminho: string): Decimal | null {
  const valor = texto(pai, caminho);
  if (valor === null) return null;
  if (!NUMERO_DECIMAL.test(valor)) throw new Recusa("valor_invalido");
  return valor;
}

function decimalOuZero(pai: Elemento | null, caminho: string): Decimal {
  return decimal(pai, caminho) ?? ZERO;
}

function somar(a: Decimal | null, b: Decimal | null): Decimal | null {
  if (a === null && b === null) return null;
  const casas = (valor: Decimal) => valor.split(".")[1]?.length ?? 0;
  const escala = Math.max(casas(a ?? ZERO), casas(b ?? ZERO));
  const inteiro = (valor: Decimal) => {
    const [parte, fracao = ""] = valor.split(".");
    return BigInt(parte + fracao.padEnd(escala, "0"));
  };
  const total = inteiro(a ?? ZERO) + inteiro(b ?? ZERO);
  const sinal = total < 0n ? "-" : "";
  const digitos = (total < 0n ? -total : total).toString().padStart(escala + 1, "0");
  return escala === 0
    ? sinal + digitos
    : `${sinal}${digitos.slice(0, -escala)}.${digitos.slice(-escala)}`;
}

function dataComFuso(valor: string | null): string {
  if (valor === null || !DATA_COM_FUSO.test(valor) || Number.isNaN(Date.parse(valor))) {
    throw new Recusa("data_invalida");
  }
  return valor;
}

function municipio(valor: string | null): string | null {
  return valor !== null && /^\d{7}$/.test(valor) ? valor : null;
}

function existe(pai: Elemento | null, nomes: string[]): boolean {
  if (!pai) return false;
  for (const filho of filhos(pai, "*")) {
    if (nomes.includes(filho.localName ?? "") || existe(filho, nomes)) return true;
  }
  return false;
}

/** Elemento com esse nome e valor diferente de zero: "0.00" não conta como componente de base. */
function existeComValor(pai: Elemento | null, nomes: string[]): boolean {
  if (!pai) return false;
  for (const filho of filhos(pai, "*")) {
    if (nomes.includes(filho.localName ?? "")) {
      const valor = filho.textContent?.trim() ?? "";
      if (NUMERO_DECIMAL.test(valor) && /[1-9]/.test(valor)) return true;
    }
    if (existeComValor(filho, nomes)) return true;
  }
  return false;
}

function codigoDeRegime(valor: string | null): NotaLida["emitente"]["crt"] {
  return valor === "1" || valor === "2" || valor === "3" || valor === "4" ? valor : null;
}

/** Os grupos que a prova não cobriu: quem os traz não é conferido (spec 004, "O que não vai ao motor"). */
function gruposDoItem(imposto: Elemento | null, ibscbs: Elemento | null): GrupoNaoConferido[] {
  const grupos: GrupoNaoConferido[] = [];
  const marcar = (grupo: GrupoNaoConferido, achou: boolean) => {
    if (achou) grupos.push(grupo);
  };
  marcar("imposto_seletivo", achar(imposto, "IS") !== null);
  marcar("diferimento", existe(ibscbs, ["gDif"]));
  marcar("devolucao_tributos", existe(ibscbs, ["gDevTrib"]));
  marcar("monofasico", existe(ibscbs, ["gIBSCBSMono"]));
  marcar("tributacao_regular", existe(ibscbs, ["gTribRegular"]));
  marcar("credito_presumido", existe(ibscbs, ["gIBSCredPres", "gCBSCredPres"]));
  marcar(
    "componente_de_base_extra",
    existeComValor(imposto, ["vII", "vICMSUFDest", "vFCPUFDest", "vICMSMono"]),
  );
  return grupos;
}

function ambiente(valor: string | null): NotaLida["ambiente"] {
  if (valor === "1") return "producao";
  if (valor === "2") return "homologacao";
  throw new Recusa("ambiente_invalido");
}

function unica(lista: Elemento[]): Elemento | null {
  if (lista.length > 1) throw new Recusa("varias_notas");
  return lista[0] ?? null;
}

function tipoDoDestinatarioNfe(dest: Elemento | null): NotaLida["destinatario"]["tipo"] {
  if (!dest) return "ausente";
  if (texto(dest, "CNPJ")) return "cnpj";
  if (texto(dest, "CPF")) return "cpf";
  if (texto(dest, "idEstrangeiro") !== null || texto(dest, "enderDest/UF") === "EX")
    return "exterior";
  return "ausente";
}

function compraGovernamental(
  pai: Elemento | null,
  ente: string,
  operacao: string,
): NotaLida["compraGov"] {
  const tpEnteGov = texto(pai, ente);
  return tpEnteGov === null ? null : { tpEnteGov, tpOper: texto(pai, operacao) };
}

function situacaoDaNfse(dps: Elemento): DadosNfse["situacao"] {
  if (existe(dps, ["gSalaoParceiro", "salaoParceiro"])) return "salao_parceiro";
  return texto(dps, "serv/cServ/cTribNac")?.startsWith("9903") ? "locacao_9903" : "comum";
}

function lerNfe(inf: Elemento): NotaLida {
  const chave = exigir(inf.getAttribute("Id"), "chave_ausente").replace(/^NFe/, "");
  if (!/^\d{44}$/.test(chave)) throw new Recusa("chave_invalida");

  const ide = achar(inf, "ide");
  const modelo = texto(ide, "mod");
  if (modelo !== "55" && modelo !== "65") throw new Recusa("modelo_nao_suportado");
  const emitidaEm = dataComFuso(texto(ide, "dhEmi"));

  const emit = achar(inf, "emit");
  const dest = achar(inf, "dest");
  const crt = texto(emit, "CRT");

  const itens = filhos(inf, "det").map((det): ItemLido => {
    const prod = achar(det, "prod");
    const imposto = achar(det, "imposto");
    const ibscbs = achar(imposto, "IBSCBS");
    const g = achar(ibscbs, "gIBSCBS");
    const n = Number(det.getAttribute("nItem"));
    if (!Number.isInteger(n) || n < 1) throw new Recusa("item_invalido");
    return {
      n,
      ncm: texto(prod, "NCM"),
      nbs: texto(prod, "NBS"),
      cfop: texto(prod, "CFOP"),
      descricao: texto(prod, "xProd"),
      quantidade: decimal(prod, "qTrib") ?? decimal(prod, "qCom"),
      unidade: texto(prod, "uTrib") ?? texto(prod, "uCom"),
      componentes: {
        vProd: decimalOuZero(prod, "vProd"),
        vFrete: decimalOuZero(prod, "vFrete"),
        vSeg: decimalOuZero(prod, "vSeg"),
        vOutro: decimalOuZero(prod, "vOutro"),
        vDesc: decimalOuZero(prod, "vDesc"),
        vICMS: decimalOuZero(imposto, "ICMS/*/vICMS"),
        vFCP: decimalOuZero(imposto, "ICMS/*/vFCP"),
        vPIS: decimalOuZero(imposto, "PIS/*/vPIS"),
        vCOFINS: decimalOuZero(imposto, "COFINS/*/vCOFINS"),
      },
      cst: texto(ibscbs, "CST"),
      cClassTrib: texto(ibscbs, "cClassTrib"),
      gruposNaoConferidos: gruposDoItem(imposto, ibscbs),
      declarado: g
        ? {
            vBC: decimal(g, "vBC"),
            pIBSUF: decimal(g, "gIBSUF/pIBSUF"),
            vIBSUF: decimal(g, "gIBSUF/vIBSUF"),
            pIBSMun: decimal(g, "gIBSMun/pIBSMun"),
            vIBSMun: decimal(g, "gIBSMun/vIBSMun"),
            vIBS: decimal(g, "vIBS"),
            pCBS: decimal(g, "gCBS/pCBS"),
            vCBS: decimal(g, "gCBS/vCBS"),
          }
        : null,
    };
  });
  if (itens.length === 0) throw new Recusa("sem_itens");

  const totalIbscbs = achar(inf, "total/IBSCBSTot");
  return {
    versaoLeitor: VERSAO_LEITOR,
    modelo: modelo === "65" ? "nfce" : "nfe",
    chave,
    numero: exigir(texto(ide, "nNF"), "numero_ausente"),
    serie: texto(ide, "serie"),
    emitidaEm,
    competencia: emitidaEm.slice(0, 7),
    ambiente: ambiente(texto(ide, "tpAmb")),
    emitente: {
      cnpj: exigir(texto(emit, "CNPJ"), "emitente_sem_cnpj"),
      razaoSocial: texto(emit, "xNome") ?? "",
      uf: texto(emit, "enderEmit/UF"),
      municipioIbge: municipio(texto(emit, "enderEmit/cMun")),
      simples: crt === null ? null : crt !== "3",
      crt: codigoDeRegime(crt),
    },
    municipioFatoGerador: municipio(texto(ide, "cMunFG")),
    compraGov: compraGovernamental(achar(ide, "gCompraGov"), "tpEnteGov", "tpOperGov"),
    destinatario: {
      tipo: tipoDoDestinatarioNfe(dest),
      cnpj: texto(dest, "CNPJ"),
      uf: texto(dest, "enderDest/UF"),
      municipioIbge: municipio(texto(dest, "enderDest/cMun")),
    },
    itens,
    totais: {
      vNF: exigir(decimal(inf, "total/ICMSTot/vNF"), "total_ausente"),
      vBC: decimal(totalIbscbs, "vBCIBSCBS"),
      vIBS: decimal(totalIbscbs, "gIBS/vIBS"),
      vCBS: decimal(totalIbscbs, "gCBS/vCBS"),
    },
    nfse: null,
  };
}

function tipoDoTomador(toma: Elemento | null): NotaLida["destinatario"]["tipo"] {
  if (!toma) return "ausente";
  if (texto(toma, "CNPJ")) return "cnpj";
  if (texto(toma, "CPF")) return "cpf";
  if (texto(toma, "NIF") !== null || texto(toma, "cNaoNIF") !== null) return "exterior";
  return "ausente";
}

function lerNfse(inf: Elemento): NotaLida {
  const chave = exigir(inf.getAttribute("Id"), "chave_ausente").replace(/^NFS/, "");
  if (!/^\d{50}$/.test(chave)) throw new Recusa("chave_invalida");

  const dps = achar(inf, "DPS/infDPS");
  if (!dps) throw new Recusa("sem_dps");
  const emit = achar(inf, "emit");
  const toma = achar(dps, "toma");
  const ibscbsNota = achar(inf, "IBSCBS");
  const ibscbsDps = achar(dps, "IBSCBS");
  const grupoDps = achar(ibscbsDps, "valores/trib/gIBSCBS");
  const competencia = exigir(texto(dps, "dCompet"), "competencia_ausente");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(competencia)) throw new Recusa("data_invalida");
  const emitidaEm = dataComFuso(texto(dps, "dhEmi") ?? `${competencia}T00:00:00-03:00`);
  const opSimpNac = texto(dps, "prest/regTrib/opSimpNac");

  const vServ = exigir(decimal(dps, "valores/vServPrest/vServ"), "valor_ausente");
  const vDescIncond = decimalOuZero(dps, "valores/vDescCondIncond/vDescIncond");
  const vPIS = decimalOuZero(dps, "valores/trib/tribFed/piscofins/vPis");
  const vCOFINS = decimalOuZero(dps, "valores/trib/tribFed/piscofins/vCofins");
  const vIBSUF = decimal(ibscbsNota, "totCIBS/gIBS/gIBSUFTot/vIBSUF");
  const vIBSMun = decimal(ibscbsNota, "totCIBS/gIBS/gIBSMunTot/vIBSMun");
  const vIBSTot = decimal(ibscbsNota, "totCIBS/gIBS/vIBSTot");
  const vCBS = decimal(ibscbsNota, "totCIBS/gCBS/vCBS");
  const vBC = decimal(ibscbsNota, "valores/vBC");
  const municipioTomador = municipio(texto(toma, "end/endNac/cMun"));

  const dadosNfse: DadosNfse = {
    cIndOp: texto(ibscbsDps, "cIndOp"),
    cLocalidadeIncid: texto(ibscbsNota, "cLocalidadeIncid"),
    cTribNac: texto(dps, "serv/cServ/cTribNac"),
    opSimpNac,
    vServ,
    vDescIncond,
    vISSQN: decimalOuZero(inf, "valores/vISSQN"),
    vPIS,
    vCOFINS,
    vIBSTot,
    municipioPrestador: municipio(texto(emit, "enderNac/cMun")),
    municipioTomador,
    municipioPrestacao: municipio(texto(dps, "serv/locPrest/cLocPrestacao")),
    dataCompetencia: competencia,
    cLocIncid: municipio(texto(inf, "cLocIncid")),
    municipioDestinatarioIbscbs: municipio(texto(ibscbsDps, "dest/end/endNac/cMun")),
    situacao: situacaoDaNfse(dps),
  };

  const item: ItemLido = {
    n: 1,
    ncm: null,
    nbs: texto(dps, "serv/cServ/cNBS"),
    cfop: null,
    descricao: null,
    quantidade: "1",
    unidade: "UN",
    componentes: {
      vProd: vServ,
      vFrete: ZERO,
      vSeg: ZERO,
      vOutro: ZERO,
      vDesc: vDescIncond,
      vICMS: ZERO,
      vFCP: ZERO,
      vPIS,
      vCOFINS,
    },
    cst: texto(grupoDps, "CST"),
    cClassTrib: texto(grupoDps, "cClassTrib"),
    gruposNaoConferidos: gruposDoItem(null, grupoDps),
    declarado:
      vBC === null
        ? null
        : {
            vBC,
            pIBSUF: decimal(ibscbsNota, "valores/uf/pIBSUF"),
            vIBSUF,
            pIBSMun: decimal(ibscbsNota, "valores/mun/pIBSMun"),
            vIBSMun,
            vIBS: somar(vIBSUF, vIBSMun),
            pCBS: decimal(ibscbsNota, "valores/fed/pCBS"),
            vCBS,
          },
  };

  return {
    versaoLeitor: VERSAO_LEITOR,
    modelo: "nfse",
    chave,
    numero: exigir(texto(inf, "nNFSe"), "numero_ausente"),
    serie: texto(dps, "serie"),
    emitidaEm,
    competencia: competencia.slice(0, 7),
    ambiente: ambiente(texto(dps, "tpAmb")),
    emitente: {
      cnpj: exigir(texto(emit, "CNPJ"), "emitente_sem_cnpj"),
      razaoSocial: texto(emit, "xNome") ?? "",
      uf: texto(emit, "enderNac/UF"),
      municipioIbge: municipio(texto(emit, "enderNac/cMun")),
      simples: opSimpNac === null ? null : opSimpNac !== "1",
      crt: null,
    },
    municipioFatoGerador: null,
    compraGov: compraGovernamental(ibscbsDps, "tpEnteGov", "tpOper"),
    destinatario: {
      tipo: tipoDoTomador(toma),
      cnpj: texto(toma, "CNPJ"),
      uf: municipioTomador ? (UF_POR_CODIGO[municipioTomador.slice(0, 2)] ?? null) : null,
      municipioIbge: municipioTomador,
    },
    itens: [item],
    totais: {
      vNF: decimal(ibscbsNota, "totCIBS/vTotNF") ?? decimal(inf, "valores/vLiq") ?? vServ,
      vBC,
      vIBS: vIBSTot,
      vCBS,
    },
    nfse: dadosNfse,
  };
}

function lerCancelamento(raiz: Elemento): Leitura {
  const inf = achar(raiz, "evento/infEvento");
  if (texto(inf, "tpEvento") !== "110111") throw new Recusa("evento_nao_tratado");
  const chave = texto(inf, "chNFe");
  if (!chave || !/^\d{44}$/.test(chave)) throw new Recusa("chave_invalida");
  return { tipo: "cancelamento", chave };
}

function lerDocumento(raiz: Elemento): Leitura {
  switch (raiz.localName) {
    case "procEventoNFe":
      return lerCancelamento(raiz);
    case "NFSe": {
      const inf = unica(filhos(raiz, "infNFSe"));
      if (!inf) throw new Recusa("sem_inf_nota");
      return { tipo: "nota", nota: lerNfse(inf) };
    }
    case "NFe":
    case "nfeProc":
    case "procNFe":
    case "enviNFe": {
      const nota = unica(raiz.localName === "NFe" ? [raiz] : filhos(raiz, "NFe"));
      const inf = nota ? unica(filhos(nota, "infNFe")) : null;
      if (!inf) throw new Recusa("sem_inf_nota");
      return { tipo: "nota", nota: lerNfe(inf) };
    }
    default:
      return { tipo: "nao_e_nota" };
  }
}

export function lerNota(xml: string | Uint8Array): Leitura {
  const entrada = prepararEntrada(xml);
  if ("recusa" in entrada) {
    return entrada.recusa === "nao_e_nota"
      ? { tipo: "nao_e_nota" }
      : { tipo: "fora_do_leiaute", motivo: entrada.recusa };
  }
  if (!entrada.texto.trimStart().startsWith("<")) return { tipo: "nao_e_nota" };

  try {
    const documento = new DOMParser({
      onError: (nivel) => {
        if (nivel !== "warning") throw new Recusa("xml_malformado");
      },
    }).parseFromString(entrada.texto, "text/xml");
    const raiz = documento.documentElement;
    if (!raiz || (raiz.namespaceURI !== NS_NFE && raiz.namespaceURI !== NS_NFSE))
      return { tipo: "nao_e_nota" };
    return lerDocumento(raiz);
  } catch (erro) {
    return {
      tipo: "fora_do_leiaute",
      motivo: erro instanceof Recusa ? erro.motivo : "xml_malformado",
    };
  }
}
