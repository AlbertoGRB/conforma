// Um arquivo só: o web importa este módulo sem extensão e o worker com `.ts`, então ele não importa nada além de tipos.
import type {
  CabeNoPlano,
  EstadoDaConta,
  PodeDescer,
  SituacaoConta,
  SituacaoPelaData,
} from "./tipos.ts";

export type * from "./tipos.ts";

export const DIAS_DE_TOLERANCIA = 7;
const DIA_MS = 24 * 60 * 60 * 1000;
const BRASILIA_MS = 3 * 60 * 60 * 1000;

/** Dia civil de Brasília (UTC-3, sem horário de verão) de um instante, contado desde 1970. */
export function diaDeBrasilia(instante: Date): number {
  return Math.floor((instante.getTime() - BRASILIA_MS) / DIA_MS);
}

/** Dia de uma data sem horário (vencimento): guardada como meia-noite UTC, vale o dia UTC. */
export function diaDaData(data: Date): number {
  return Math.floor(data.getTime() / DIA_MS);
}

/** Quantos dias faltam para o instante `fim`, contando dias de Brasília. Negativo se já passou. */
export function diasAte(fim: Date, hoje: Date): number {
  return diaDeBrasilia(fim) - diaDeBrasilia(hoje);
}

/**
 * A situação que a conta deveria ter hoje, só pelas datas. Quem paga leva a conta a `ativa` pelo
 * webhook; aqui só o relógio decide o que muda sozinho: teste que acabou, atraso e cancelamento.
 * - cancelada: vale desde `canceladaEm` e não volta sozinha;
 * - teste: até `testeAte`; depois disso a conta fica só leitura (`suspensa`);
 * - ativa ou atrasada: 0 dias após o vencimento é em dia, de 1 a 7 é `atrasada`, a partir de 8 é `suspensa`;
 * - suspensa só sai dela por pagamento confirmado.
 */
export const situacaoPelaData: SituacaoPelaData = (conta, hoje) => {
  if (conta.situacao === "cancelada") return "cancelada";
  if (conta.canceladaEm && conta.canceladaEm.getTime() <= hoje.getTime()) return "cancelada";
  if (conta.situacao === "suspensa") return "suspensa";
  if (conta.situacao === "teste") {
    return hoje.getTime() >= conta.testeAte.getTime() ? "suspensa" : "teste";
  }
  return situacaoDoAtraso(conta, hoje);
};

function situacaoDoAtraso(conta: EstadoDaConta, hoje: Date): SituacaoConta {
  if (!conta.vencimentoAberto) return "ativa";
  const diasDeAtraso = diaDeBrasilia(hoje) - diaDaData(conta.vencimentoAberto);
  if (diasDeAtraso <= 0) return "ativa";
  return diasDeAtraso <= DIAS_DE_TOLERANCIA ? "atrasada" : "suspensa";
}

/** teste, ativa e atrasada escrevem; suspensa e cancelada só leem. */
export function podeEscrever(situacao: SituacaoConta): boolean {
  return situacao === "teste" || situacao === "ativa" || situacao === "atrasada";
}

/** Responde se cabe mais um: o uso atual ainda tem de ficar dentro do limite depois de entrar. */
export const cabeNoPlano: CabeNoPlano = (uso, plano, o) => {
  if (o === "cnpj") return uso.cnpjs + 1 <= plano.limiteCnpjs;
  return plano.limitePessoas === null || uso.pessoas + 1 <= plano.limitePessoas;
};

/** Descer só vale se o uso couber no plano novo; `sobram` é quanto passa do limite. */
export const podeDescer: PodeDescer = (uso, planoNovo) => {
  const sobram = {
    cnpjs: Math.max(0, uso.cnpjs - planoNovo.limiteCnpjs),
    pessoas:
      planoNovo.limitePessoas === null ? 0 : Math.max(0, uso.pessoas - planoNovo.limitePessoas),
  };
  return { pode: sobram.cnpjs === 0 && sobram.pessoas === 0, sobram };
};
