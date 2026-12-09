/**
 * Motor simulado para os testes: refaz as contas da prova com alíquotas fixas e responde no
 * contrato da porta `MotorCalculo`. Não fala com rede.
 */
import type {
  Calculo,
  Decimal,
  ErroMotor,
  ItemCalculado,
  MotorCalculo,
  NomeMotor,
  Resposta,
  VersaoMotor,
} from "../../motor/index.ts";
import { deEscalado, escalar } from "../decimal.ts";

export const VERSAO_RR: VersaoMotor = {
  motor: "regime-regular",
  versaoApp: "1.7.2",
  versaoDb: "V0073",
  dataVersaoDb: "2026-11-09",
};
export const VERSAO_SN: VersaoMotor = {
  motor: "simples-nacional",
  versaoApp: "1.0.2",
  versaoDb: "V0071",
  dataVersaoDb: "2026-10-01",
};

export type OpcoesDoMotorFalso = {
  /** Faz toda chamada responder INDISPONIVEL. */
  indisponivel?: boolean;
  /** Versão do regime regular a cada chamada (para simular troca no meio da nota). */
  versoesRegular?: VersaoMotor[];
  /** Operação inteira recusada com este código. */
  recusaDaOperacao?: { tipo: ErroMotor["tipo"]; codigo: string };
};

const ok = <T>(dados: T, versao: VersaoMotor): Resposta<T> => ({
  ok: true,
  dados,
  versao,
  duracaoMs: 1,
});
const falha = <T>(erro: ErroMotor, versao?: VersaoMotor): Resposta<T> => ({
  ok: false,
  erro,
  erros: [erro],
  ...(versao ? { versao } : {}),
});

/** base x percentual ÷ 100, meio para cima, em duas casas. */
function valorExato(base: Decimal, p: Decimal): Decimal {
  const x = escalar(base) * escalar(p); // escala 12
  const centavos = (x / 100n + 5n * 10n ** 9n) / 10n ** 10n;
  return `${centavos / 100n}.${String(centavos % 100n).padStart(2, "0")}`;
}

const TOTAIS = {
  baseCalculo: null,
  ibsUf: "0.00",
  ibsMun: "0.00",
  ibs: null,
  cbs: null,
  impostoSeletivo: null,
};

export function motorFalso(opcoes: OpcoesDoMotorFalso = {}): MotorCalculo & { chamadas: string[] } {
  const chamadas: string[] = [];
  let contagem = 0;
  const versaoRegular = (): VersaoMotor => {
    const lista = opcoes.versoesRegular;
    if (!lista) return VERSAO_RR;
    return lista[Math.min(contagem++, lista.length - 1)] as VersaoMotor;
  };
  const indisponivel = <T>(): Resposta<T> | null =>
    opcoes.indisponivel
      ? falha({ tipo: "INDISPONIVEL", codigo: "MOTOR_INDISPONIVEL", mensagem: "fora do ar" })
      : null;
  const recusa = <T>(): Resposta<T> | null =>
    opcoes.recusaDaOperacao
      ? falha({ ...opcoes.recusaDaOperacao, mensagem: "recusada" }, VERSAO_RR)
      : null;

  return {
    chamadas,
    async versao(motor: NomeMotor) {
      chamadas.push("versao");
      const v = motor === "simples-nacional" ? VERSAO_SN : VERSAO_RR;
      return indisponivel<VersaoMotor>() ?? ok(v, v);
    },
    async aquecer() {
      chamadas.push("aquecer");
    },
    async calcularRegimeGeral(op) {
      chamadas.push("regime-geral");
      const antes = indisponivel<Calculo>() ?? recusa<Calculo>();
      if (antes) return antes;
      const ano = Number(op.dhFatoGerador.slice(0, 4));
      const itens: ItemCalculado[] = op.itens.map((item) => {
        if (item.ncm === "84713012" && item.cClassTrib === "200003") {
          return {
            numero: item.numero,
            estado: "INCONSISTENCIA_ENTRADA",
            erros: [
              {
                tipo: "NEGOCIO",
                codigo: "REG-011",
                mensagem: "classificação",
                item: item.numero,
                campo: "ncm",
              },
            ],
          };
        }
        const zerado = item.cClassTrib === "200003";
        const base = item.baseCalculo ?? "0.00";
        const nominal = item.aliquotasNominais;
        const pUf = ano >= 2027 ? (nominal?.ibsEstadual ?? "0") : "0.10";
        const pMun = ano >= 2027 ? (nominal?.ibsMunicipal ?? "0") : "0.00";
        const pCbs = ano >= 2027 ? (nominal?.cbs ?? "0") : "0.90";
        const t = (p: Decimal) => ({
          aliquota: p,
          aliquotaEfetiva: zerado ? "0.00" : p,
          valor: zerado ? "0.00" : valorExato(base, p),
        });
        const ibsUf = t(pUf);
        const ibsMun = t(pMun);
        return {
          numero: item.numero,
          estado: ano >= 2027 ? "CALCULO_SIMULADO" : "CALCULADO",
          erros: [],
          baseCalculo: base,
          ibsUf,
          ibsMun,
          ibs: {
            aliquota: "0",
            aliquotaEfetiva: "0",
            valor: deEscalado(escalar(ibsUf.valor) + escalar(ibsMun.valor)),
          },
          cbs: t(pCbs),
        };
      });
      return ok({ itens, totais: TOTAIS, erros: [], bruto: {} }, versaoRegular());
    },
    async calcularSimples(op) {
      chamadas.push("simples");
      const antes = indisponivel<Calculo>();
      if (antes) return antes;
      const itens: ItemCalculado[] = op.itens.map((item) => {
        const erro = (codigo: string, campo?: string): ErroMotor => ({
          tipo: "NEGOCIO",
          codigo,
          mensagem: "m",
          item: item.numero,
          ...(campo ? { campo } : {}),
        });
        if (item.cClassTrib === "999999")
          return {
            numero: item.numero,
            estado: "INCONSISTENCIA_ENTRADA",
            erros: [erro("VSN-047", "cClassTrib")],
          };
        if (!item.cAtivSN)
          return { numero: item.numero, estado: "NAO_CALCULADO", erros: [erro("CATIVSN_AUSENTE")] };
        if (!item.pIBSSN || !item.pCBSSN)
          return {
            numero: item.numero,
            estado: "INCONSISTENCIA_ENTRADA",
            erros: [erro("VSN-004")],
          };
        return {
          numero: item.numero,
          estado: "CALCULADO",
          erros: [],
          baseCalculo: item.baseCalculo,
          ibs: {
            aliquota: item.pIBSSN,
            aliquotaEfetiva: item.pIBSSN,
            valor: valorExato(item.baseCalculo, item.pIBSSN),
          },
          cbs: {
            aliquota: item.pCBSSN,
            aliquotaEfetiva: item.pCBSSN,
            valor: valorExato(item.baseCalculo, item.pCBSSN),
          },
        };
      });
      return ok({ itens, totais: TOTAIS, erros: [], bruto: {} }, VERSAO_SN);
    },
    async baseNfe(e) {
      chamadas.push("base-nfe");
      const antes = indisponivel<{ base: Decimal; bruto: unknown }>();
      if (antes) return antes;
      const soma =
        escalar(e.vProd ?? "0") +
        escalar(e.vFrete ?? "0") +
        escalar(e.vSeg ?? "0") +
        escalar(e.vOutro ?? "0") -
        escalar(e.vDesc ?? "0");
      return ok({ base: deEscalado(soma), bruto: {} }, versaoRegular());
    },
    async baseNfse(e) {
      chamadas.push("base-nfse");
      const antes = indisponivel<{
        baseRegimeGeral: Decimal | null;
        baseSimples: Decimal | null;
        avisos: string[];
        bruto: unknown;
      }>();
      if (antes) return antes;
      const base =
        escalar(e.vServ ?? "0") -
        escalar(e.vDescIncond ?? "0") -
        escalar(e.vISSQN ?? "0") -
        escalar(e.vPIS ?? "0") -
        escalar(e.vCOFINS ?? "0");
      return ok(
        { baseRegimeGeral: deEscalado(base), baseSimples: null, avisos: [], bruto: {} },
        versaoRegular(),
      );
    },
    async validarXml(xml) {
      chamadas.push("validar-xml");
      const antes = indisponivel<{ valido: boolean; erros: ErroMotor[] }>();
      if (antes) return antes;
      const invalido = xml.includes("invalido");
      return ok(
        {
          valido: !invalido,
          erros: invalido
            ? [{ tipo: "NEGOCIO", codigo: "XSD-001", mensagem: "elemento inesperado na linha 3" }]
            : [],
        },
        versaoRegular(),
      );
    },
    async validarIndicadorNfse(e) {
      chamadas.push("validar-indicador");
      const antes = indisponivel<{ valido: boolean }>();
      if (antes) return antes;
      return ok({ valido: e.cIndOp !== "020201" }, versaoRegular());
    },
    async localDaOperacaoNfse() {
      chamadas.push("local");
      const antes = indisponivel<{ codigoLocalIncidencia: string; localIncidencia: string }>();
      if (antes) return antes;
      return ok({ codigoLocalIncidencia: "2", localIncidencia: "Tomador" }, versaoRegular());
    },
    async indicadoresNfse(nbs) {
      chamadas.push("indicadores");
      const antes = indisponivel<{ cIndOp: string; descricao: string }[]>();
      if (antes) return antes;
      const lista = nbs === "115013000" ? ["100301"] : ["020201", "100301"];
      return ok(
        lista.map((cIndOp) => ({ cIndOp, descricao: "x" })),
        versaoRegular(),
      );
    },
    async classificacoesNfse() {
      chamadas.push("classificacoes");
      const antes = indisponivel<{ cst: string; cClassTrib: string; descricao: string }[]>();
      if (antes) return antes;
      return ok([{ cst: "000", cClassTrib: "000001", descricao: "x" }], versaoRegular());
    },
  };
}
