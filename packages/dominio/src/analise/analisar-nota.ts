/**
 * `analisarNota`: a nota lida contra os motores, pela porta `MotorCalculo` (spec 004, "Entrada do
 * motor" e "Comparação"). Puro: sem relógio, sem env, sem banco. Só vira pendência o que o motor, ou
 * uma conta sobre os valores da própria nota, prova; o resto é "não apurado", com o motivo.
 */
import type {
  Calculo,
  Decimal,
  ErroMotor,
  ItemCalculado,
  ItemRegimeGeral,
  ItemSimples,
  Resposta,
  VersaoMotor,
} from "../motor/index.ts";
import type { ItemLido, NotaLida } from "../nota/index.ts";
import { chaveDaCausa, type QuemDeclarou } from "./chave-da-causa.ts";
import { CATALOGO } from "./catalogo.ts";
import { dadosLimpos } from "./dados.ts";
import {
  arredondarParaCentavos,
  deEscalado,
  diferencaEmCentavos,
  difereDeUmCentavo,
  escalar,
  iguais,
  somar,
} from "./decimal.ts";
import {
  TETO_DE_PENDENCIAS_POR_NOTA,
  type AnaliseAdiada,
  type AnaliseFeita,
  type CodigoDePendencia,
  type Conferencias,
  type DadosDaPendencia,
  type EntradaDaAnalise,
  type ItemComparado,
  type MotivoNaoApurado,
  type NaoApurado,
  type PendenciaNova,
  type PortasDaAnalise,
  type Severidade,
  type ValoresDoItem,
  type VersoesDoMotor,
} from "./tipos.ts";

const UF_POR_CODIGO: Record<string, string> = {
  "11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO",
  "21": "MA", "22": "PI", "23": "CE", "24": "RN", "25": "PB", "26": "PE", "27": "AL",
  "28": "SE", "29": "BA", "31": "MG", "32": "ES", "33": "RJ", "35": "SP", "41": "PR",
  "42": "SC", "43": "RS", "50": "MS", "51": "MT", "52": "GO", "53": "DF",
}; // prettier-ignore

const VERSAO_DA_OPERACAO = "1.0.0";
const TPDOC_NFSE = 91;
const CAMPOS_DE_CLASSIFICACAO = ["ncm", "nbs", "cst", "cClassTrib"];
const CODIGOS_DE_CLASSIFICACAO_SN = [
  "VSN-021", "VSN-022", "VSN-023", "VSN-047", "VSN-048", "VSN-049", "VSN-050",
]; // prettier-ignore
const CODIGOS_DE_ALIQUOTA_SN = ["VSN-004", "VSN-006"];
const LIMITE_DE_LISTA = 30;
const LIMITE_DE_ITENS_AFETADOS = 50;

class Adiar extends Error {
  motivo: AnaliseAdiada["motivo"];
  constructor(motivo: AnaliseAdiada["motivo"]) {
    super(motivo);
    this.motivo = motivo;
  }
}

/** Motores que a nota usa: a chave de versão da análise leva o do Simples só quando ele roda. */
export function usaMotorDoSimples(nota: NotaLida): boolean {
  return nota.modelo !== "nfse" && (nota.emitente.crt === "1" || nota.emitente.crt === "2");
}

/** Leitor anterior à 2.0.0 não trouxe os campos que a entrada do motor exige. */
export function leitorAtualizado(versaoLeitor: string): boolean {
  const maior = Number(versaoLeitor.split(".")[0]);
  return Number.isFinite(maior) && maior >= 2;
}

type Estado = {
  e: EntradaDaAnalise;
  p: PortasDaAnalise;
  regular: VersaoMotor[];
  simples: VersaoMotor[];
  pendencias: PendenciaNova[];
  naoApurado: NaoApurado[];
  itens: Map<number, ItemComparado>;
  conferidos: Set<CodigoDePendencia>;
  conferencias: Conferencias;
  foraDaReforma: boolean;
  simulado: boolean;
};

async function chamar<T>(s: Estado, r: Promise<Resposta<T>>): Promise<Resposta<T>> {
  const resposta = await r;
  if (resposta.ok) {
    (resposta.versao.motor === "simples-nacional" ? s.simples : s.regular).push(resposta.versao);
  } else if (
    resposta.erros.some((x) => x.tipo === "INDISPONIVEL") ||
    resposta.erro.tipo === "INDISPONIVEL"
  ) {
    throw new Adiar("motor_indisponivel");
  }
  return resposta;
}

function motivoDaFalha(erro: ErroMotor): MotivoNaoApurado {
  if (erro.tipo === "CONTRATO") return "contrato_do_motor";
  if (erro.tipo === "ENTRADA_INVALIDA") return "entrada_recusada_pelo_motor";
  if (erro.codigo === "VSN-019") return "mei_fora_do_escopo";
  return "erro_do_motor";
}

/** Falha da operação inteira: REG-028 vira `fora_da_reforma`; o resto, "não apurado" com o código. */
function registrarFalha(
  s: Estado,
  r: { erro: ErroMotor; erros: ErroMotor[] },
  item: number | null,
  motivo?: MotivoNaoApurado,
): void {
  if (r.erros.some((x) => x.codigo === "REG-028") || r.erro.codigo === "REG-028") {
    s.foraDaReforma = true;
    return;
  }
  s.naoApurado.push({
    item,
    motivo: motivo ?? motivoDaFalha(r.erro),
    codigoDoMotor: r.erro.codigo.slice(0, 60),
  });
}

function nao(
  s: Estado,
  motivo: MotivoNaoApurado,
  item: number | null = null,
  codigo: string | null = null,
  grupos?: string[],
) {
  const registro: NaoApurado = { item, motivo, codigoDoMotor: codigo };
  if (grupos && grupos.length > 0) registro.grupos = grupos;
  s.naoApurado.push(registro);
}

function severidade(codigo: CodigoDePendencia, s: Estado): Severidade {
  const base = CATALOGO[codigo].severidade;
  const deAliquota = ["ibs_esfera_errada", "ibs_diferente", "cbs_diferente"].includes(codigo);
  return deAliquota && s.simulado && base !== "revisar" ? "revisar" : base;
}

function pendenciar(
  s: Estado,
  codigo: CodigoDePendencia,
  p: {
    item: number;
    campo?: string;
    declarado?: Decimal | null;
    motor?: Decimal | null;
    unidade?: "reais" | "percentual" | null;
    impacto?: bigint | null;
    dados?: DadosDaPendencia;
    chave: string;
  },
): void {
  s.pendencias.push({
    codigo,
    severidade: severidade(codigo, s),
    item: p.item,
    campo: p.campo ?? "",
    declarado: p.declarado ?? null,
    motor: p.motor ?? null,
    unidade: p.unidade ?? null,
    impactoCentavos: p.impacto ?? null,
    dados: dadosLimpos(p.dados ?? {}),
    chaveDaCausa: p.chave,
  });
}

function valoresDeclarados(item: ItemLido): ValoresDoItem | null {
  const d = item.declarado;
  if (!d) return null;
  return {
    baseCalculo: d.vBC,
    ibsUf: { aliquota: d.pIBSUF, valor: d.vIBSUF },
    ibsMun: { aliquota: d.pIBSMun, valor: d.vIBSMun },
    ibs: { aliquota: null, valor: d.vIBS },
    cbs: { aliquota: d.pCBS, valor: d.vCBS },
  };
}

function valoresDoMotor(c: ItemCalculado): ValoresDoItem {
  const t = (x: ItemCalculado["cbs"]) => (x ? { aliquota: x.aliquota, valor: x.valor } : null);
  return {
    baseCalculo: c.baseCalculo ?? null,
    ibsUf: t(c.ibsUf),
    ibsMun: t(c.ibsMun),
    ibs: t(c.ibs),
    cbs: t(c.cbs),
  };
}

function registrarItem(
  s: Estado,
  item: ItemLido,
  situacao: ItemComparado["situacao"],
  calc: ItemCalculado | null,
  baseDoMotor: Decimal | null = null,
): void {
  const anterior = s.itens.get(item.n);
  s.itens.set(item.n, {
    n: item.n,
    situacao,
    estadoNoMotor: calc?.estado ?? anterior?.estadoNoMotor ?? null,
    codigosDoMotor: calc
      ? calc.erros.map((x) => x.codigo.slice(0, 60))
      : (anterior?.codigosDoMotor ?? []),
    baseDoMotor: baseDoMotor ?? anterior?.baseDoMotor ?? null,
    declarado: valoresDeclarados(item),
    motor: calc ? valoresDoMotor(calc) : (anterior?.motor ?? null),
    memoriaDeCalculo: calc ?? null,
  });
}

function ncmOuNbs(item: ItemLido): string | null {
  return item.ncm ?? item.nbs;
}

function ufDoCodigo(codigo: string): string | undefined {
  return UF_POR_CODIGO[codigo.slice(0, 2)];
}

function aliquotasNominais(s: Estado, item: ItemLido) {
  const ref = s.e.referencia;
  if (ref) return { cbs: ref.cbs, ibsEstadual: ref.ibsEstadual, ibsMunicipal: ref.ibsMunicipal };
  const d = item.declarado;
  return { cbs: d?.pCBS ?? "0", ibsEstadual: d?.pIBSUF ?? "0", ibsMunicipal: d?.pIBSMun ?? "0" };
}

/* ---------- Comparação ---------- */

function conferirBase(
  s: Estado,
  item: ItemLido,
  esperada: Decimal,
  modelo: NotaLida["modelo"],
): void {
  const declarada = item.declarado?.vBC ?? null;
  if (declarada === null) return;
  const motor = arredondarParaCentavos(esperada);
  if (iguais(declarada, motor)) return;
  const desconto = item.componentes.vDesc;
  const foraDaBase =
    escalar(desconto) > 0n && escalar(declarada) - escalar(motor) === escalar(desconto);
  const componentes = (Object.entries(item.componentes) as [string, Decimal][])
    .filter(
      ([nome, v]) => ["vDesc", "vFrete", "vSeg", "vOutro"].includes(nome) && escalar(v) !== 0n,
    )
    .map(([nome]) => nome);
  const codigo: CodigoDePendencia = foraDaBase ? "desconto_fora_da_base" : "base_diferente";
  pendenciar(s, codigo, {
    item: item.n,
    campo: "vBC",
    declarado: declarada,
    motor,
    unidade: "reais",
    impacto: diferencaEmCentavos(declarada, motor),
    dados: foraDaBase ? { descontoDoItem: desconto } : { componentes },
    chave: chaveDaCausa(codigo, { modelo, componentes }),
  });
}

function compararValores(
  s: Estado,
  item: ItemLido,
  c: ItemCalculado,
  modelo: NotaLida["modelo"],
  comEsferas: boolean,
): void {
  const d = item.declarado;
  if (!d) return;
  const cClassTrib = item.cClassTrib;
  if (comEsferas && c.ibsUf && c.ibsMun) {
    const difAliquota =
      !iguais(d.pIBSUF, c.ibsUf.aliquota) || !iguais(d.pIBSMun, c.ibsMun.aliquota);
    if (difAliquota) {
      const trocada = iguais(d.pIBSUF, c.ibsMun.aliquota) && iguais(d.pIBSMun, c.ibsUf.aliquota);
      const codigo: CodigoDePendencia = trocada ? "ibs_esfera_errada" : "ibs_diferente";
      pendenciar(s, codigo, {
        item: item.n,
        campo: !iguais(d.pIBSUF, c.ibsUf.aliquota) ? "pIBSUF" : "pIBSMun",
        declarado: d.pIBSUF,
        motor: c.ibsUf.aliquota,
        unidade: "percentual",
        dados: {
          ...(d.pIBSUF !== null ? { aliquotaUfDeclarada: d.pIBSUF } : {}),
          ...(d.pIBSMun !== null ? { aliquotaMunDeclarada: d.pIBSMun } : {}),
          aliquotaUfMotor: c.ibsUf.aliquota,
          aliquotaMunMotor: c.ibsMun.aliquota,
        },
        chave: chaveDaCausa(codigo, {
          modelo,
          cClassTrib,
          declaradas: { uf: d.pIBSUF, mun: d.pIBSMun },
          doMotor: { uf: c.ibsUf.aliquota, mun: c.ibsMun.aliquota },
        }),
      });
    } else {
      const pares: [string, Decimal | null, Decimal | undefined][] = [
        ["vIBSUF", d.vIBSUF, c.ibsUf.valor],
        ["vIBSMun", d.vIBSMun, c.ibsMun.valor],
        ["vIBS", d.vIBS, c.ibs?.valor],
      ];
      valorDiferente(s, item, pares, "ibs_diferente", modelo, c);
    }
  } else if (!comEsferas && c.ibs) {
    valorDiferente(s, item, [["vIBS", d.vIBS, c.ibs.valor]], "ibs_diferente", modelo, c);
  }
  if (c.cbs) {
    const mesmaAliquota = comEsferas ? iguais(d.pCBS, c.cbs.aliquota) : true;
    if (!mesmaAliquota) {
      pendenciar(s, "cbs_diferente", {
        item: item.n,
        campo: "pCBS",
        declarado: d.pCBS,
        motor: c.cbs.aliquota,
        unidade: "percentual",
        dados: {
          ...(d.pCBS !== null ? { aliquotaDeclarada: d.pCBS } : {}),
          aliquotaMotor: c.cbs.aliquota,
        },
        chave: chaveDaCausa("cbs_diferente", {
          modelo,
          cClassTrib,
          aliquotaDeclarada: d.pCBS,
          aliquotaDoMotor: c.cbs.aliquota,
        }),
      });
    } else if (!iguais(d.vCBS, c.cbs.valor)) {
      const centavo = difereDeUmCentavo(d.vCBS, c.cbs.valor);
      const codigo: CodigoDePendencia = centavo ? "arredondamento_um_centavo" : "cbs_diferente";
      pendenciar(s, codigo, {
        item: item.n,
        campo: "vCBS",
        declarado: d.vCBS,
        motor: c.cbs.valor,
        unidade: "reais",
        impacto: diferencaEmCentavos(d.vCBS, c.cbs.valor),
        chave: chaveDaCausa(codigo, {
          modelo,
          cClassTrib,
          campo: "vCBS",
          aliquotaDeclarada: d.pCBS,
          aliquotaDoMotor: c.cbs.aliquota,
        }),
      });
    }
  }
}

/** Só o primeiro campo de valor que difere gera pendência. */
function valorDiferente(
  s: Estado,
  item: ItemLido,
  pares: [string, Decimal | null, Decimal | undefined][],
  codigoBase: CodigoDePendencia,
  modelo: NotaLida["modelo"],
  c: ItemCalculado,
): void {
  for (const [campo, declarado, motor] of pares) {
    if (motor === undefined || iguais(declarado, motor)) continue;
    const centavo = difereDeUmCentavo(declarado, motor);
    const codigo: CodigoDePendencia = centavo ? "arredondamento_um_centavo" : codigoBase;
    pendenciar(s, codigo, {
      item: item.n,
      campo,
      declarado,
      motor,
      unidade: "reais",
      impacto: diferencaEmCentavos(declarado, motor),
      chave: chaveDaCausa(codigo, {
        modelo,
        cClassTrib: item.cClassTrib,
        campo,
        declaradas: { uf: item.declarado?.pIBSUF ?? null, mun: item.declarado?.pIBSMun ?? null },
        doMotor: { uf: c.ibsUf?.aliquota ?? null, mun: c.ibsMun?.aliquota ?? null },
      }),
    });
    return;
  }
}

/**
 * Item que o motor não calculou. Devolve `true` quando o item ficou só "parcial" (Simples sem
 * alíquota: atividade e classificação conferidas, valores não).
 */
function tratarItemSemCalculo(
  s: Estado,
  item: ItemLido,
  c: ItemCalculado,
  modelo: NotaLida["modelo"],
  simples: boolean,
): void {
  const classif = c.erros.filter(
    (x) =>
      (x.campo !== undefined && CAMPOS_DE_CLASSIFICACAO.includes(x.campo)) ||
      (simples && CODIGOS_DE_CLASSIFICACAO_SN.includes(x.codigo)),
  );
  const campos = new Set<string>();
  for (const erro of classif) {
    const campo =
      erro.campo && CAMPOS_DE_CLASSIFICACAO.includes(erro.campo) ? erro.campo : "cClassTrib";
    if (campos.has(campo)) continue;
    campos.add(campo);
    pendenciar(s, "classificacao_incompativel", {
      item: item.n,
      campo,
      dados: {
        codigoDoMotor: erro.codigo.slice(0, 60),
        ...(item.cst ? { cst: item.cst } : {}),
        ...(item.cClassTrib ? { cClassTrib: item.cClassTrib } : {}),
        ...(item.ncm ? { ncm: item.ncm } : {}),
        ...(item.nbs ? { nbs: item.nbs } : {}),
      },
      chave: chaveDaCausa("classificacao_incompativel", {
        modelo,
        cst: item.cst,
        cClassTrib: item.cClassTrib,
        ncmOuNbs: ncmOuNbs(item),
      }),
    });
  }
  if (classif.length > 0) {
    registrarItem(s, item, "nao_apurado", c);
    return;
  }
  if (
    simples &&
    c.erros.length > 0 &&
    c.erros.every((x) => CODIGOS_DE_ALIQUOTA_SN.includes(x.codigo))
  ) {
    nao(s, "aliquota_simples_ausente", item.n, c.erros[0]?.codigo ?? null);
    registrarItem(s, item, "parcial", c);
    return;
  }
  const codigo = c.erros[0]?.codigo ?? c.estado;
  if (simples && c.estado === "NAO_CALCULADO")
    nao(s, "simples_nao_calculado", item.n, codigo.slice(0, 60));
  else nao(s, "erro_do_motor", item.n, codigo.slice(0, 60));
  registrarItem(s, item, "nao_apurado", c);
}

function conferirItem(
  s: Estado,
  item: ItemLido,
  c: ItemCalculado | undefined,
  modelo: NotaLida["modelo"],
  simples: boolean,
  comEsferas: boolean,
): void {
  if (!c) {
    nao(s, "erro_do_motor", item.n, null);
    registrarItem(s, item, "nao_apurado", null);
    return;
  }
  if (c.estado === "CALCULADO" || c.estado === "CALCULO_SIMULADO") {
    if (c.estado === "CALCULO_SIMULADO") s.simulado = true;
    const antes = s.pendencias.length;
    compararValores(s, item, c, modelo, comEsferas);
    registrarItem(s, item, "conferido", s.pendencias.length > antes ? c : null);
    return;
  }
  tratarItemSemCalculo(s, item, c, modelo, simples);
}

function conferirTotais(s: Estado, nota: NotaLida): void {
  const t = nota.totais;
  if (t.vBC === null && t.vIBS === null && t.vCBS === null) {
    pendenciar(s, "grupo_ibscbs_ausente", {
      item: 0,
      campo: "IBSCBSTot",
      dados: { campoDoTotal: "IBSCBSTot" },
      chave: chaveDaCausa("grupo_ibscbs_ausente", {
        modelo: nota.modelo,
        ncmOuNbs: ncmOuNbs(nota.itens[0] as ItemLido),
      }),
    });
    return;
  }
  const comGrupo = nota.itens.filter((i) => i.declarado);
  const campos: ["vBC" | "vCBS" | "vIBS", Decimal | null][] = [
    ["vBC", t.vBC],
    ["vCBS", t.vCBS],
    ["vIBS", t.vIBS],
  ];
  for (const [campo, declarado] of campos) {
    const soma = somar(comGrupo.map((i) => i.declarado?.[campo] ?? null));
    if (iguais(declarado, soma)) continue;
    pendenciar(s, "total_nao_fecha", {
      item: 0,
      campo,
      declarado,
      motor: soma,
      unidade: "reais",
      impacto: diferencaEmCentavos(declarado, soma),
      dados: { campoDoTotal: campo },
      chave: chaveDaCausa("total_nao_fecha", { modelo: nota.modelo, campo }),
    });
  }
}

/* ---------- Fluxos ---------- */

async function conferirLeiaute(s: Estado, nota: NotaLida): Promise<void> {
  const xml = await s.p.xml();
  if (xml === null) {
    s.conferencias.leiaute = "nao_conferido";
    return;
  }
  const r = await chamar(s, s.p.motor.validarXml(xml, nota.modelo, "nota"));
  if (!r.ok) {
    registrarFalha(s, r, null);
    s.conferencias.leiaute = "nao_conferido";
    return;
  }
  s.conferidos.add("xml_fora_do_leiaute");
  if (r.dados.valido) {
    s.conferencias.leiaute = "ok";
    return;
  }
  s.conferencias.leiaute = "invalido";
  const erro = r.dados.erros[0];
  pendenciar(s, "xml_fora_do_leiaute", {
    item: 0,
    dados: {
      ...(erro ? { codigoDoMotor: erro.codigo.slice(0, 60) } : {}),
      ...(erro ? { mensagemDoLeiaute: erro.mensagem.slice(0, 300) } : {}),
    },
    chave: chaveDaCausa("xml_fora_do_leiaute", { modelo: nota.modelo }),
  });
}

function semGrupo(s: Estado, nota: NotaLida, itens: ItemLido[]): void {
  const primeiro = itens[0];
  pendenciar(s, "grupo_ibscbs_ausente", {
    item: 0,
    campo: "IBSCBS",
    dados: { itensAfetados: itens.slice(0, LIMITE_DE_ITENS_AFETADOS).map((i) => i.n) },
    chave: chaveDaCausa("grupo_ibscbs_ausente", {
      modelo: nota.modelo,
      ncmOuNbs: primeiro ? ncmOuNbs(primeiro) : null,
    }),
  });
  for (const item of itens) registrarItem(s, item, "sem_grupo", null);
}

/** Separa os itens que vão ao motor dos que ficam sem grupo ou com grupo ainda não conferido. */
function separarItens(s: Estado, nota: NotaLida) {
  const semGrupoIbs: ItemLido[] = [];
  const conferiveis: ItemLido[] = [];
  for (const item of nota.itens) {
    if (item.gruposNaoConferidos.length > 0) {
      nao(s, "tributacao_nao_coberta", item.n, null, item.gruposNaoConferidos);
      registrarItem(s, item, "nao_apurado", null);
    } else if (!item.declarado || item.declarado.vBC === null) semGrupoIbs.push(item);
    else conferiveis.push(item);
  }
  return { semGrupoIbs, conferiveis };
}

function anoDoFatoGerador(nota: NotaLida): number {
  return Number(nota.emitidaEm.slice(0, 4));
}

async function nfeRegimeGeral(s: Estado, nota: NotaLida): Promise<void> {
  const { semGrupoIbs, conferiveis } = separarItens(s, nota);
  if (semGrupoIbs.length > 0) semGrupo(s, nota, semGrupoIbs);
  s.conferidos.add("grupo_ibscbs_ausente");
  const ano = anoDoFatoGerador(nota);
  const tipoDocumento = nota.modelo === "nfce" ? 65 : 55;
  s.simulado = ano >= 2027;
  s.conferencias.aliquota =
    ano >= 2027 ? (s.e.referencia ? "referencia" : "nao_verificada") : "motor";

  const bases = await Promise.all(
    conferiveis.map(async (item) => {
      const c = item.componentes;
      const r = await chamar(
        s,
        s.p.motor.baseNfe({
          anoFatoGerador: ano,
          tipoDocumento,
          natureza: "bem",
          vProd: c.vProd, vFrete: c.vFrete, vSeg: c.vSeg, vOutro: c.vOutro, vDesc: c.vDesc,
          vICMS: c.vICMS, vFCP: c.vFCP, vPIS: c.vPIS, vCOFINS: c.vCOFINS,
          vIS: "0",
        }),
      ); // prettier-ignore
      return { item, r };
    }),
  );
  const baseDoMotor = new Map<number, Decimal>();
  for (const { item, r } of bases) {
    if (r.ok) {
      baseDoMotor.set(item.n, r.dados.base);
      conferirBase(s, item, r.dados.base, nota.modelo);
    } else registrarFalha(s, r, item.n);
  }
  if (bases.some(({ r }) => r.ok)) {
    s.conferidos.add("base_diferente");
    s.conferidos.add("desconto_fora_da_base");
  }

  if (conferiveis.length > 0 && !s.foraDaReforma) {
    if (nota.municipioFatoGerador === null) {
      nao(s, "dado_ausente_na_nota", null, null);
    } else {
      const itens: ItemRegimeGeral[] = conferiveis.map((item) => ({
        numero: item.n,
        ...(item.ncm ? { ncm: item.ncm } : {}),
        cst: item.cst ?? "",
        cClassTrib: item.cClassTrib ?? "",
        baseCalculo: item.declarado?.vBC ?? "0",
        quantidade: item.quantidade ?? "0",
        ...(item.unidade ? { unidade: item.unidade } : {}),
        ...(ano >= 2027 ? { aliquotasNominais: aliquotasNominais(s, item) } : {}),
      }));
      // O motor confere se o município pertence à UF (REG-018); na nota real é a mesma UF da chave.
      const uf = ufDoCodigo(nota.municipioFatoGerador);
      const r = await chamar(
        s,
        s.p.motor.calcularRegimeGeral({
          id: s.e.notaId,
          versao: VERSAO_DA_OPERACAO,
          dhFatoGerador: nota.emitidaEm,
          municipio: Number(nota.municipioFatoGerador),
          ...(uf ? { uf } : {}),
          tpDoc: tipoDocumento,
          itens,
        }),
      );
      if (!r.ok) registrarFalha(s, r, null);
      else {
        concluirCalculo(s, conferiveis, r.dados, nota.modelo, false, true);
      }
    }
  }
  conferirTotais(s, nota);
  s.conferidos.add("total_nao_fecha");
}

function concluirCalculo(
  s: Estado,
  itens: ItemLido[],
  calculo: Calculo,
  modelo: NotaLida["modelo"],
  simples: boolean,
  comEsferas: boolean,
): void {
  const porNumero = new Map(calculo.itens.map((c) => [c.numero, c]));
  for (const item of itens)
    conferirItem(s, item, porNumero.get(item.n), modelo, simples, comEsferas);
  for (const c of [
    "classificacao_incompativel",
    "ibs_esfera_errada",
    "ibs_diferente",
    "cbs_diferente",
    "arredondamento_um_centavo",
  ] as const)
    s.conferidos.add(c);
}

async function nfeSimples(s: Estado, nota: NotaLida): Promise<void> {
  const itens: ItemLido[] = [];
  for (const item of nota.itens) {
    if (item.gruposNaoConferidos.length > 0) {
      nao(s, "tributacao_nao_coberta", item.n, null, item.gruposNaoConferidos);
      registrarItem(s, item, "nao_apurado", null);
    } else itens.push(item);
  }
  s.conferencias.aliquota = "motor";
  if (itens.length > 0) {
    const aliq = s.e.simples.aliquotas;
    const entradas: ItemSimples[] = itens.map((item) => {
      const c = item.componentes;
      const formula = deEscalado(
        escalar(c.vProd) +
          escalar(c.vFrete) +
          escalar(c.vSeg) +
          escalar(c.vOutro) -
          escalar(c.vDesc),
      );
      const classificacao = item.ncm ? { ncm: item.ncm } : item.nbs ? { nbs: item.nbs } : {};
      return {
        numero: item.n,
        ...(s.e.simples.cAtivSN ? { cAtivSN: s.e.simples.cAtivSN } : {}),
        cClassTrib: item.cClassTrib ?? "",
        ...classificacao,
        baseCalculo: item.declarado?.vBC ?? formula,
        valorImpostoSeletivo: "0.00",
        ...(aliq ? { pIBSSN: aliq.pIBS, pCBSSN: aliq.pCBS } : {}),
      };
    });
    const r = await chamar(
      s,
      s.p.motor.calcularSimples({
        id: s.e.notaId,
        versao: VERSAO_DA_OPERACAO,
        data: nota.emitidaEm.slice(0, 10),
        tpDoc: nota.modelo === "nfce" ? "65" : "55",
        CRT: nota.emitente.crt ?? "",
        itens: entradas,
      }),
    );
    if (!r.ok) registrarFalha(s, r, null);
    else concluirCalculo(s, itens, r.dados, nota.modelo, true, false);
  }
  const comGrupo = nota.itens.some((i) => i.declarado);
  if (comGrupo) conferirTotais(s, nota);
  s.conferidos.add("total_nao_fecha");
}

function quemDeclarou(nota: NotaLida, declarado: string): QuemDeclarou {
  const n = nota.nfse;
  if (!n) return "outro";
  if (declarado === n.municipioPrestador) return "prestador";
  if (declarado === n.municipioTomador) return "tomador";
  if (declarado === n.municipioPrestacao) return "prestacao";
  return "outro";
}

async function nfse(s: Estado, nota: NotaLida): Promise<void> {
  const dados = nota.nfse;
  const item = nota.itens[0];
  if (!dados || !item) {
    nao(s, "dado_ausente_na_nota");
    return;
  }
  s.conferidos.add("grupo_ibscbs_ausente");
  if (!item.declarado || item.declarado.vBC === null) {
    semGrupo(s, nota, [item]);
    return;
  }
  if (dados.opSimpNac === null) return nao(s, "regime_ausente");
  if (dados.opSimpNac !== "1") return nao(s, "nfse_prestador_do_simples");
  if (dados.situacao !== "comum")
    return nao(s, "tributacao_nao_coberta", null, null, [dados.situacao]);
  if (nota.compraGov) return nao(s, "tributacao_nao_coberta", null, null, ["compra_governamental"]);
  if (item.gruposNaoConferidos.length > 0) {
    nao(s, "tributacao_nao_coberta", 1, null, item.gruposNaoConferidos);
    registrarItem(s, item, "nao_apurado", null);
    return;
  }
  const data = dados.dataCompetencia;
  const ano = Number(data.slice(0, 4));
  s.simulado = ano >= 2027;
  s.conferencias.aliquota =
    ano >= 2027 ? (s.e.referencia ? "referencia" : "nao_verificada") : "motor";
  const nbs = item.nbs;
  const cIndOp = dados.cIndOp;
  const cClassTrib = item.cClassTrib;
  const cst = item.cst;
  const localDeclarado = dados.cLocalidadeIncid ?? dados.cLocIncid;
  if (
    nbs === null ||
    cIndOp === null ||
    cClassTrib === null ||
    cst === null ||
    localDeclarado === null
  ) {
    return nao(s, "dado_ausente_na_nota");
  }

  // 4. indicador × classificação × NBS
  const valida = await chamar(s, s.p.motor.validarIndicadorNfse({ cIndOp, cClassTrib, nbs, data }));
  if (!valida.ok) return registrarFalha(s, valida, 1, "consulta_do_motor_falhou");
  s.conferidos.add("indicador_incompativel");
  s.conferidos.add("classificacao_incompativel");
  if (!valida.dados.valido) {
    const indicadores = await chamar(s, s.p.motor.indicadoresNfse(nbs, data));
    if (!indicadores.ok) return registrarFalha(s, indicadores, 1, "consulta_do_motor_falhou");
    const validos = indicadores.dados.map((i) => i.cIndOp);
    registrarItem(s, item, "nao_apurado", null);
    if (!validos.includes(cIndOp)) {
      pendenciar(s, "indicador_incompativel", {
        item: 1,
        campo: "cIndOp",
        dados: { cIndOp, nbs, admitidas: validos.slice(0, LIMITE_DE_LISTA) },
        chave: chaveDaCausa("indicador_incompativel", { modelo: "nfse", cIndOp, nbs }),
      });
      return;
    }
    const classes = await chamar(s, s.p.motor.classificacoesNfse(nbs, data));
    if (!classes.ok) return registrarFalha(s, classes, 1, "consulta_do_motor_falhou");
    pendenciar(s, "classificacao_incompativel", {
      item: 1,
      campo: "cClassTrib",
      dados: {
        cst,
        cClassTrib,
        nbs,
        cIndOp,
        admitidas: classes.dados.map((c) => c.cClassTrib).slice(0, LIMITE_DE_LISTA),
      },
      chave: chaveDaCausa("classificacao_incompativel", {
        modelo: "nfse",
        cst,
        cClassTrib,
        ncmOuNbs: nbs,
      }),
    });
    return;
  }

  // 5. local de incidência
  const local = await chamar(s, s.p.motor.localDaOperacaoNfse(cIndOp, data));
  if (!local.ok) registrarFalha(s, local, 1, "consulta_do_motor_falhou");
  else {
    const codigo = Number(local.dados.codigoLocalIncidencia);
    const esperado =
      codigo === 1
        ? (dados.municipioDestinatarioIbscbs ?? dados.municipioTomador)
        : codigo === 2
          ? dados.municipioTomador
          : codigo === 3
            ? dados.municipioPrestador
            : codigo === 4
              ? dados.municipioPrestacao
              : null;
    s.conferidos.add("local_incidencia_diferente");
    if (esperado === null) nao(s, "local_de_incidencia_nao_lido", 1, null);
    else if (esperado !== localDeclarado) {
      pendenciar(s, "local_incidencia_diferente", {
        item: 1,
        campo: "cLocIncid",
        dados: {
          cIndOp,
          municipioDeclarado: localDeclarado,
          municipioEsperado: esperado,
          localDoMotor: local.dados.codigoLocalIncidencia,
        },
        chave: chaveDaCausa("local_incidencia_diferente", {
          modelo: "nfse",
          cIndOp,
          quemDeclarou: quemDeclarou(nota, localDeclarado),
        }),
      });
    }
  }

  // 6. base
  const base = await chamar(
    s,
    s.p.motor.baseNfse({
      anoFatoGerador: ano,
      opSimpNac: 1,
      situacao: "comum",
      vServ: dados.vServ,
      vDescIncond: dados.vDescIncond,
      vISSQN: dados.vISSQN,
      vPIS: dados.vPIS,
      vCOFINS: dados.vCOFINS,
    }),
  );
  let baseDoMotor: Decimal | null = null;
  if (!base.ok) registrarFalha(s, base, 1);
  else if (base.dados.baseRegimeGeral === null) nao(s, "base_nao_calculada", 1, null);
  else {
    baseDoMotor = base.dados.baseRegimeGeral;
    conferirBase(s, item, baseDoMotor, "nfse");
    s.conferidos.add("base_diferente");
    s.conferidos.add("desconto_fora_da_base");
  }

  // 7. imposto
  const uf = ufDoCodigo(localDeclarado);
  const r = await chamar(
    s,
    s.p.motor.calcularRegimeGeral({
      id: s.e.notaId,
      versao: VERSAO_DA_OPERACAO,
      dhFatoGerador: `${data}T00:00:00-03:00`,
      municipio: Number(localDeclarado),
      ...(uf ? { uf } : {}),
      tpDoc: TPDOC_NFSE,
      itens: [
        {
          numero: 1,
          nbs,
          cst,
          cClassTrib,
          baseCalculo: item.declarado.vBC,
          quantidade: "1",
          unidade: "UN",
          ...(ano >= 2027 ? { aliquotasNominais: aliquotasNominais(s, item) } : {}),
        },
      ],
    }),
  );
  if (!r.ok) registrarFalha(s, r, null);
  else {
    concluirCalculo(s, [item], r.dados, "nfse", false, true);
    const registro = s.itens.get(1);
    if (registro && baseDoMotor) registro.baseDoMotor = baseDoMotor;
  }

  // 8. total do IBS
  const ibsItem = item.declarado.vIBS;
  if (!iguais(dados.vIBSTot, ibsItem)) {
    pendenciar(s, "total_nao_fecha", {
      item: 0,
      campo: "vIBS",
      declarado: dados.vIBSTot,
      motor: ibsItem,
      unidade: "reais",
      impacto: diferencaEmCentavos(dados.vIBSTot, ibsItem),
      dados: { campoDoTotal: "vIBS" },
      chave: chaveDaCausa("total_nao_fecha", { modelo: "nfse", campo: "vIBS" }),
    });
  }
  s.conferidos.add("total_nao_fecha");
}

/* ---------- Entrada ---------- */

function chaveDeVersao(v: VersaoMotor): string {
  return `${v.versaoApp}/${v.versaoDb}/${v.dataVersaoDb}`;
}

function versoes(s: Estado): VersoesDoMotor | null {
  const unica = (lista: VersaoMotor[]): VersaoMotor | null | undefined => {
    const primeira = lista[0];
    if (!primeira) return null;
    return lista.every((v) => chaveDeVersao(v) === chaveDeVersao(primeira)) ? primeira : undefined;
  };
  const rr = unica(s.regular);
  const sn = unica(s.simples);
  if (rr === undefined || sn === undefined) return null;
  return { regimeRegular: rr, simplesNacional: sn };
}

async function executar(
  e: EntradaDaAnalise,
  p: PortasDaAnalise,
): Promise<AnaliseFeita | "versao_mudou"> {
  const nota = e.nota;
  const s: Estado = {
    e,
    p,
    regular: [],
    simples: [],
    pendencias: [],
    naoApurado: [],
    itens: new Map(),
    conferidos: new Set(),
    conferencias: { leiaute: "nao_conferido", aliquota: "motor", pendenciasTruncadas: 0 },
    foraDaReforma: false,
    simulado: false,
  };
  const encerrar = (resultado: AnaliseFeita["resultado"]): AnaliseFeita => ({
    resultado,
    simulado: resultado === "fora_da_reforma" ? false : s.simulado,
    versaoMotor: { regimeRegular: null, simplesNacional: null },
    conferencias: s.conferencias,
    itens: [],
    pendencias: [],
    naoApurado: s.naoApurado,
    conferidos: [],
  });

  if (anoDoFatoGerador(nota) < 2026) return encerrar("fora_da_reforma");
  if (nota.ambiente === "homologacao") {
    nao(s, "nota_de_homologacao");
    return encerrar("nao_apurado");
  }
  if (!leitorAtualizado(nota.versaoLeitor)) {
    nao(s, "leitor_desatualizado");
    return encerrar("nao_apurado");
  }

  await conferirLeiaute(s, nota);

  if (!s.foraDaReforma) {
    if (nota.modelo === "nfse") {
      await nfse(s, nota);
    } else if (nota.compraGov) {
      nao(s, "tributacao_nao_coberta", null, null, ["compra_governamental"]);
    } else if (nota.emitente.crt === null) nao(s, "regime_ausente");
    else if (nota.emitente.crt === "4") nao(s, "mei_fora_do_escopo");
    else if (nota.emitente.crt === "3") await nfeRegimeGeral(s, nota);
    else await nfeSimples(s, nota);
  }

  const v = versoes(s);
  if (v === null) return "versao_mudou";

  let resultado: AnaliseFeita["resultado"];
  if (s.foraDaReforma) resultado = "fora_da_reforma";
  else if (s.pendencias.length > 0) resultado = "com_pendencia";
  else if (s.naoApurado.length > 0) resultado = "nao_apurado";
  else resultado = "conforme";

  if (resultado === "fora_da_reforma") {
    return { ...encerrar(resultado), versaoMotor: v };
  }
  const truncadas = Math.max(0, s.pendencias.length - TETO_DE_PENDENCIAS_POR_NOTA);
  s.conferencias.pendenciasTruncadas = truncadas;
  return {
    resultado,
    simulado: s.simulado,
    versaoMotor: v,
    conferencias: s.conferencias,
    itens: [...s.itens.values()].sort((a, b) => a.n - b.n),
    pendencias: s.pendencias.slice(0, TETO_DE_PENDENCIAS_POR_NOTA),
    naoApurado: s.naoApurado,
    conferidos: [...s.conferidos],
  };
}

/**
 * Analisa uma nota. `INDISPONIVEL` em qualquer chamada devolve `AnaliseAdiada`; versões diferentes
 * do motor na mesma nota refazem a análise uma vez e, se repetir, também adiam.
 */
export async function analisarNota(
  e: EntradaDaAnalise,
  p: PortasDaAnalise,
): Promise<AnaliseFeita | AnaliseAdiada> {
  try {
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const r = await executar(e, p);
      if (r !== "versao_mudou") return r;
    }
    return { adiada: true, motivo: "versao_mudou" };
  } catch (erro) {
    if (erro instanceof Adiar) return { adiada: true, motivo: erro.motivo };
    throw erro;
  }
}
