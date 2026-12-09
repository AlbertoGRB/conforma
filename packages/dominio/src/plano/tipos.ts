/** Contrato congelado do domínio de planos e da situação da conta (spec 008). */
export type SituacaoConta = "teste" | "ativa" | "atrasada" | "suspensa" | "cancelada";
export type CodigoPlano = "essencial" | "escritorio" | "carteira";

export type Uso = { cnpjs: number; pessoas: number };
export type LimitesDoPlano = { limiteCnpjs: number; limitePessoas: number | null };

export type EstadoDaConta = {
  situacao: SituacaoConta;
  testeAte: Date;
  /** Vencimento da cobrança mais antiga ainda em aberto. */
  vencimentoAberto: Date | null;
  canceladaEm: Date | null;
};

/** Assinaturas congeladas; a implementação fica nesta pasta e sai pelo `index.ts`. */
export type SituacaoPelaData = (conta: EstadoDaConta, hoje: Date) => SituacaoConta;
/** teste, ativa e atrasada escrevem; suspensa e cancelada só leem. */
export type PodeEscrever = (situacao: SituacaoConta) => boolean;
export type CabeNoPlano = (uso: Uso, plano: LimitesDoPlano, o: "cnpj" | "pessoa") => boolean;
export type PodeDescer = (uso: Uso, planoNovo: LimitesDoPlano) => { pode: boolean; sobram: Uso };
