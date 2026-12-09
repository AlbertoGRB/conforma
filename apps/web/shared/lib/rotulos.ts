import type { Enquadramento, Papel, Regime, SituacaoCliente } from "@/shared/contratos/v1";

export const ROTULO_PAPEL: Record<Papel, string> = {
  dono: "Dono",
  analista: "Analista",
  leitura: "Somente leitura",
};

export const DESCRICAO_PAPEL: Record<Papel, string> = {
  dono: "Faz tudo: escritório, equipe e exclusão de cliente.",
  analista: "Cadastra e edita clientes e contatos.",
  leitura: "Só vê, não altera nada.",
};

export const ROTULO_REGIME: Record<Regime, string> = {
  regular: "Lucro real ou presumido",
  simples: "Simples Nacional",
  mei: "MEI",
};

export const ROTULO_ENQUADRAMENTO: Record<Enquadramento, string> = {
  lucro_real: "Lucro Real",
  lucro_presumido: "Lucro Presumido",
  real_ou_presumido: "Lucro Real ou Presumido (a definir)",
  simples: "Simples Nacional",
  simples_hibrido: "Simples Nacional híbrido (IBS e CBS fora do DAS)",
  mei: "MEI",
};

/** Rótulo curto para a coluna da lista, onde o nome inteiro não cabe. */
export const ROTULO_CURTO_ENQUADRAMENTO: Record<Enquadramento, string> = {
  ...ROTULO_ENQUADRAMENTO,
  real_ou_presumido: "Real ou Presumido",
  simples_hibrido: "Simples híbrido",
};

export const ROTULO_SITUACAO: Record<SituacaoCliente, string> = {
  ativo: "Ativo",
  pausado: "Pausado",
  arquivado: "Arquivado",
};
