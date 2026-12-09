/**
 * Contrato congelado do leitor de notas (spec 003). A nota lida carrega tudo o que o leitor da
 * prova (`prova-motor/harness/conferir.py`) manda ao motor; campo novo entra com `versaoLeitor` novo.
 * Decimal é sempre string, nunca number: dinheiro não passa por ponto flutuante.
 */
export type Decimal = string;

export type ModeloNota = "nfe" | "nfce" | "nfse";

/** Grupos da nota que o Conforma ainda não confere (spec 004): a nota vira "não apurado". */
export type GrupoNaoConferido =
  | "imposto_seletivo"
  | "diferimento"
  | "devolucao_tributos"
  | "monofasico"
  | "tributacao_regular"
  | "credito_presumido"
  | "componente_de_base_extra";

export type NotaLida = {
  versaoLeitor: string;
  modelo: ModeloNota;
  chave: string;
  numero: string;
  serie: string | null;
  /** ISO 8601 com fuso. */
  emitidaEm: string;
  /** yyyy-MM */
  competencia: string;
  ambiente: "producao" | "homologacao";
  emitente: {
    cnpj: string;
    razaoSocial: string;
    uf: string | null;
    municipioIbge: string | null;
    simples: boolean | null;
    /** Código de regime tributário da NF-e e da NFC-e (leitor 2.0.0); NFS-e: null. */
    crt: "1" | "2" | "3" | "4" | null;
  };
  /** cMunFG da NF-e e da NFC-e (leitor 2.0.0); NFS-e: null. */
  municipioFatoGerador: string | null;
  /** Compra governamental declarada (leitor 2.0.0). */
  compraGov: { tpEnteGov: string; tpOper: string | null } | null;
  /** Do destinatário fica só tipo, UF e município: CPF nunca sai do leitor. */
  destinatario: {
    tipo: "cnpj" | "cpf" | "exterior" | "ausente";
    cnpj: string | null;
    uf: string | null;
    municipioIbge: string | null;
  };
  itens: ItemLido[];
  totais: { vNF: Decimal; vBC: Decimal | null; vIBS: Decimal | null; vCBS: Decimal | null };
  nfse: DadosNfse | null;
};

export type ItemLido = {
  n: number;
  ncm: string | null;
  nbs: string | null;
  cfop: string | null;
  /** Descrição do produto da NF-e (a 015 usa). Texto livre da NFS-e nunca entra. */
  descricao: string | null;
  quantidade: Decimal | null;
  unidade: string | null;
  componentes: {
    vProd: Decimal;
    vFrete: Decimal;
    vSeg: Decimal;
    vOutro: Decimal;
    vDesc: Decimal;
    vICMS: Decimal;
    vFCP: Decimal;
    vPIS: Decimal;
    vCOFINS: Decimal;
  };
  cst: string | null;
  cClassTrib: string | null;
  /** Grupos do item que a análise ainda não confere (leitor 2.0.0). */
  gruposNaoConferidos: GrupoNaoConferido[];
  declarado: {
    vBC: Decimal | null;
    pIBSUF: Decimal | null;
    vIBSUF: Decimal | null;
    pIBSMun: Decimal | null;
    vIBSMun: Decimal | null;
    vIBS: Decimal | null;
    pCBS: Decimal | null;
    vCBS: Decimal | null;
  } | null;
};

export type DadosNfse = {
  cIndOp: string | null;
  cLocalidadeIncid: string | null;
  cTribNac: string | null;
  opSimpNac: string | null;
  vServ: Decimal;
  vDescIncond: Decimal;
  vISSQN: Decimal;
  vPIS: Decimal;
  vCOFINS: Decimal;
  vIBSTot: Decimal | null;
  municipioPrestador: string | null;
  municipioTomador: string | null;
  municipioPrestacao: string | null;
  /** dCompet inteira, yyyy-MM-dd (leitor 2.0.0). */
  dataCompetencia: string;
  /** cLocIncid do elemento da nota (leitor 2.0.0). */
  cLocIncid: string | null;
  /** IBSCBS/dest/end/endNac/cMun (leitor 2.0.0). */
  municipioDestinatarioIbscbs: string | null;
  situacao: "comum" | "locacao_9903" | "salao_parceiro";
};

export type Leitura =
  | { tipo: "nota"; nota: NotaLida }
  | { tipo: "cancelamento"; chave: string }
  | { tipo: "nao_e_nota" }
  | { tipo: "fora_do_leiaute"; motivo: string };

export type SituacaoAssinatura = "valida" | "invalida" | "ausente";

/** Assinaturas congeladas; a implementação fica nesta pasta e sai pelo `index.ts`. */
export type LerNota = (xml: string) => Leitura;
export type ConferirAssinatura = (xml: string) => SituacaoAssinatura;
/** "…" mais os 6 últimos dígitos: a chave inteira nunca vai para log. */
export type MascararChave = (chave: string) => string;
