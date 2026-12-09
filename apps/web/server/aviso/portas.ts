import type { CanalMensagem } from "@conforma/dominio/mensagem";
import type { Aviso, AvisoComTexto, DadosDaNota } from "@/shared/contratos/v1-aviso";

/**
 * O que o aviso precisa do mundo de fora. A análise (004) é lida direto das tabelas `causa`,
 * `pendencia` e `nota` pela função `contexto_do_aviso`: a 006 não chama função SQL da 004.
 */

export type ItemDaEntrada = { causaId: string; notaIds?: string[] };

export type ItemDoContexto = {
  causaId: string;
  codigo: string;
  notasTotal: number;
  /** As oito primeiras, em ordem de emissão. */
  notas: { id: string; modelo: "nfe" | "nfce" | "nfse"; numero: string }[];
  pendenciasAbertas: number;
  /** Decimal em reais; nulo = não mensurado. */
  valorEmJogo: string | null;
  ncm: string | null;
  nbs: string | null;
  /** Só de NF-e e NFC-e, até 300 caracteres e ainda sem limpeza. */
  descricao: string | null;
};

export type ContextoDoAviso = {
  escritorioId: string;
  cliente: { id: string; nome: string; situacao: "ativo" | "pausado" | "arquivado" };
  escritorio: { nome: string };
  contato: {
    id: string;
    nome: string;
    recebeAvisos: boolean;
    temTelefone: boolean;
    temEmail: boolean;
    canalPreferido: CanalMensagem | null;
  };
  whatsapp: { conectado: boolean; canalDeAtendimento: string | null };
  itens: ItemDoContexto[];
};

export type NovoAviso = {
  clienteId: string;
  contatoId: string;
  canal: CanalMensagem;
  assunto: string;
  texto: string;
  origem: "ia" | "reserva";
  editado: boolean;
  modelo: string | null;
  motivoReserva: string | null;
  itens: ItemDaEntrada[];
  idRequisicao: string;
};

export type FiltroDeAvisos = {
  clienteId?: string;
  causaId?: string;
  notaId?: string;
  situacao?: string;
  pagina: number;
  porPagina: number;
};

/** O banco recusou por regra de negócio; o código é um dos de `MOTIVOS_DE_REGRA_DO_AVISO`. */
export class RecusaDoAviso extends Error {
  constructor(
    readonly codigo:
      | "CLIENTE_INATIVO"
      | "CONTATO_NAO_RECEBE_AVISOS"
      | "CONTATO_SEM_CANAL"
      | "NADA_PARA_AVISAR"
      | "ITENS_INVALIDOS",
  ) {
    super(`aviso recusado: ${codigo}`);
    this.name = "RecusaDoAviso";
  }
}

/** Itens sem o título: o serviço o acrescenta pelo catálogo da 004. */
export type AvisoDoBanco = Omit<Aviso, "itens"> & {
  itens: { causaId: string; codigo: string; notasTotal: number; escopo: "causa" | "notas" }[];
};
export type AvisoComTextoDoBanco = AvisoDoBanco & { texto: string | null };

/** Leitura e escrita com a sessão da pessoa: as funções do banco conferem o papel e o escritório. */
export interface RepositorioDoAviso {
  dadosDaNota(notaId: string): Promise<DadosDaNota | null>;
  registrarCpfExibido(notaId: string): Promise<boolean>;
  contexto(
    clienteId: string,
    contatoId: string,
    itens: ItemDaEntrada[],
  ): Promise<ContextoDoAviso | null>;
  avisadasRecentemente(contatoId: string, itens: ItemDaEntrada[]): Promise<number>;
  /** Nulo = não visível. Lança `RecusaDoAviso`. */
  criar(aviso: NovoAviso): Promise<string | null>;
  listar(filtro: FiltroDeAvisos): Promise<{ total: number; itens: AvisoDoBanco[] }>;
  detalhe(avisoId: string): Promise<AvisoComTextoDoBanco | null>;
}

export type DependenciasDoAviso = { repositorio: RepositorioDoAviso };

export type { Aviso, AvisoComTexto };
