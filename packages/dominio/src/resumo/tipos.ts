/** Contrato do resumo da manhã (spec 013): o banco entrega fatos, o domínio decide o que dizer. */
import type { CodigoDePendencia, Severidade } from "../analise/index.ts";
import type { SituacaoConta } from "../plano/index.ts";

export type PapelDoResumo = "dono" | "analista" | "leitura";

export type EscopoDoResumo = {
  /** Clientes sem responsável entram no resumo. */
  semResponsavel: boolean;
  /** Fim do teste, cobrança e quarentena: coisas da conta, não de um cliente. */
  itensDeConta: boolean;
};

export type CausaDoResumo = {
  causaId: string;
  clienteId: string;
  clienteNome: string;
  /** Com o regime se sabe se o nome é de uma pessoa (MEI), e então ele não sai no resumo. */
  clienteRegime: "regular" | "simples" | "mei" | null;
  codigo: CodigoDePendencia;
  gravidade: Severidade;
  /** Quantas notas abertas esse ajuste resolve. */
  notasAbertas: number;
};

export type ContaDoResumo = {
  lotesEmQuarentena: number;
  situacao: SituacaoConta;
  /** Teste: dias até acabar. Atrasada: dias até suspender. Nos outros casos, nulo. */
  diasRestantes: number | null;
};

/** O que a pessoa precisa saber hoje, sempre contagens e ids: nada de CNPJ, CPF ou chave de acesso. */
export type FatosDoResumo = {
  /** Dia de Brasília, AAAA-MM-DD. */
  dia: string;
  pendenciasNovas: { bloqueia: number; corrigir: number; revisar: number };
  /** As que mais resolvem, da mais grave para a mais leve. */
  causas: CausaDoResumo[];
  notasFaltando: number;
  clientesSemNota: number;
  avisosQueFalharam: number;
  /** Só o dono recebe. */
  conta: ContaDoResumo | null;
};

export type ItemDaLista = {
  /** Texto montado pelo sistema, com o nome do cliente e os números reais. */
  rotulo: string;
  /** Caminho dentro do Conforma, sem o endereço do site. */
  href: string;
};
