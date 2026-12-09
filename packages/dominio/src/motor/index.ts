// Porta dos motores oficiais da Receita. Puro: sem fetch, sem env, sem relógio.
// Dinheiro e alíquota são sempre texto ("1234.56"); nunca number.

export type Decimal = string;
export type NomeMotor = "regime-regular" | "simples-nacional";

export interface VersaoMotor {
  motor: NomeMotor;
  versaoApp: string; // "1.7.2"
  versaoDb: string; // "V0073"
  dataVersaoDb: string; // "2026-11-09"
}

// União dos dois motores; valor fora da lista vira erro CONTRATO.
export type EstadoItem =
  | "CALCULADO"
  | "CALCULO_SIMULADO"
  | "NAO_CALCULADO"
  | "NAO_IMPLEMENTADO"
  | "INCONSISTENCIA_ENTRADA"
  | "FALHA_TECNICA";

export interface ErroMotor {
  tipo: "NEGOCIO" | "ENTRADA_INVALIDA" | "INDISPONIVEL" | "CONTRATO";
  codigo: string; // REG-028, VSN-019, CATIVSN_DESCONHECIDO, MOTOR_INDISPONIVEL...
  mensagem: string; // texto do motor, sem valor de campo do XML
  item?: number; // nItem / nObj quando o erro é do item
  campo?: string; // ponteiro do motor (ncm, nbs, cst, cClassTrib...)
}

export type Resposta<T> =
  | { ok: true; dados: T; versao: VersaoMotor; duracaoMs: number }
  | { ok: false; erro: ErroMotor; erros: ErroMotor[]; versao?: VersaoMotor }; // erro = erros[0]

export interface Tributo {
  aliquota: Decimal;
  aliquotaEfetiva: Decimal;
  valor: Decimal;
}

export interface ItemCalculado {
  numero: number;
  estado: EstadoItem;
  erros: ErroMotor[]; // vazio quando calculou
  cst?: string;
  cClassTrib?: string;
  baseCalculo?: Decimal;
  ibs?: Tributo; // Simples: só este; regime regular: ibsUf + ibsMun
  ibsUf?: Tributo;
  ibsMun?: Tributo;
  cbs?: Tributo;
  impostoSeletivo?: { valor: Decimal };
}

export interface Calculo {
  itens: ItemCalculado[];
  // null = "não se aplica": o motor não somou esse total porque nenhum item o calculou.
  // Nunca vira "0.00" por inferência. O regime regular devolve sempre texto; só o Simples
  // devolve null (ibsUf e ibsMun ficam "0.00": o Simples tem um IBS só, sem divisão).
  totais: {
    baseCalculo: Decimal | null;
    ibsUf: Decimal;
    ibsMun: Decimal;
    ibs: Decimal | null;
    cbs: Decimal | null;
    impostoSeletivo: Decimal | null;
  };
  erros: ErroMotor[]; // erros da operação
  bruto: unknown; // JSON do motor como veio; vira a memória de cálculo (006)
}

// Entradas: espelham o JSON do motor campo a campo, com os mesmos nomes.
// Todo valor monetário, quantidade e alíquota é Decimal (texto).

export interface AliquotasNominais {
  cbs?: Decimal;
  ibsEstadual?: Decimal;
  ibsMunicipal?: Decimal;
  impostoSeletivo?: { adValorem?: Decimal; adRem?: Decimal };
}

export interface ComponentesBaseCalculo {
  vProd?: Decimal;
  vFrete?: Decimal;
  vSeg?: Decimal;
  vOutro?: Decimal;
  vII?: Decimal;
  vIS?: Decimal;
  vDesc?: Decimal;
  vPIS?: Decimal;
  vCOFINS?: Decimal;
  vICMS?: Decimal;
  vICMSUFDest?: Decimal;
  vFCP?: Decimal;
  vFCPUFDest?: Decimal;
  vICMSMono?: Decimal;
  vISSQN?: Decimal;
}

export interface ItemRegimeGeral {
  numero: number;
  ncm?: string;
  nbs?: string;
  cst: string;
  cClassTrib: string;
  baseCalculo?: Decimal;
  quantidade?: Decimal;
  unidade?: string;
  impostoSeletivo?: {
    cst: string;
    cClassTrib: string;
    baseCalculo: Decimal;
    quantidade?: Decimal;
    unidade?: string;
    impostoInformado?: Decimal;
  };
  tributacaoRegular?: { cst: string; cClassTrib: string };
  gComponentesBC?: ComponentesBaseCalculo;
  aliquotasNominais?: AliquotasNominais;
}

export interface OperacaoRegimeGeral {
  id: string;
  versao: string;
  dhFatoGerador: string; // ISO 8601 com fuso
  municipio: number;
  uf?: string;
  tpDoc?: number;
  gCompraGov?: { tpEnteGov: number; tpOperGov?: number };
  itens: ItemRegimeGeral[];
}

export interface ItemSimples {
  numero: number;
  cAtivSN?: string;
  cClassTrib: string;
  nbs?: string;
  ncm?: string;
  baseCalculo: Decimal;
  valorImpostoSeletivo: Decimal; // obrigatório, mesmo zerado ("0.00")
  pIBSSN?: Decimal;
  pCBSSN?: Decimal;
}

export interface OperacaoSimples {
  id: string;
  versao: string;
  data: string; // YYYY-MM-DD
  tpDoc: string; // "55" ou "65"
  CRT: string;
  tpRegimeIBSCBS?: string;
  tpEnteGov?: string;
  itens: ItemSimples[];
}

export interface EntradaBaseNfe extends ComponentesBaseCalculo {
  anoFatoGerador: number;
  tipoDocumento: number; // 55 ou 65
  natureza: "bem" | "servico";
}

export interface EntradaBaseNfse {
  anoFatoGerador: number;
  opSimpNac: number; // 1 não optante, 2 MEI, 3 ME/EPP, 4 pendente
  situacao: "comum" | "salaoParceiro" | "locacao9903";
  vServ?: Decimal;
  vDescIncond?: Decimal;
  vISSQN?: Decimal;
  vPIS?: Decimal;
  vCOFINS?: Decimal;
  regApIBSCBSSN?: number;
  documentos?: { tpAjusteBC: string; vAjusteAplic: Decimal; xTpAjusteBC?: string }[];
  locacao?: {
    pCopropriedade: Decimal;
    vTotOper: Decimal;
    vDescIncondTot: Decimal;
    somaAjustesLocImoveis: Decimal;
  };
}

export interface MotorCalculo {
  versao(motor: NomeMotor): Promise<Resposta<VersaoMotor>>;
  aquecer(): Promise<void>;
  calcularRegimeGeral(op: OperacaoRegimeGeral): Promise<Resposta<Calculo>>; // /observabilidade/regime-geral
  calcularSimples(op: OperacaoSimples): Promise<Resposta<Calculo>>; // /observabilidade/simples-nacional
  baseNfe(e: EntradaBaseNfe): Promise<Resposta<{ base: Decimal; bruto: unknown }>>;
  baseNfse(e: EntradaBaseNfse): Promise<
    Resposta<{
      baseRegimeGeral: Decimal | null;
      baseSimples: Decimal | null;
      avisos: string[];
      bruto: unknown;
    }>
  >;
  validarXml(
    xml: string,
    tipo: "nfe" | "nfce" | "nfse",
    subtipo: "nota" | "grupo",
  ): Promise<Resposta<{ valido: boolean; erros: ErroMotor[] }>>;
  validarIndicadorNfse(e: {
    cTribNac?: string;
    cIndOp: string;
    cClassTrib: string;
    nbs: string;
    data: string;
  }): Promise<Resposta<{ valido: boolean }>>;
  localDaOperacaoNfse(
    cIndOp: string,
    data: string,
  ): Promise<Resposta<{ codigoLocalIncidencia: string; localIncidencia: string }>>;
  indicadoresNfse(
    nbs: string,
    data: string,
  ): Promise<Resposta<{ cIndOp: string; descricao: string }[]>>;
  classificacoesNfse(
    nbs: string,
    data: string,
  ): Promise<Resposta<{ cst: string; cClassTrib: string; descricao: string }[]>>;
}
