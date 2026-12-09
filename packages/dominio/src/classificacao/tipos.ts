/** O que o motor do regime regular publica em `dados-abertos`, já validado pelo adaptador. */
export type VersaoDoMotor = {
  versaoApp: string;
  versaoDb: string;
  dataVersaoDb: string;
  descricaoVersaoDb: string;
};

export type ClassificacaoDoMotor = {
  codigo: string;
  descricao: string;
  tipoAliquota: string;
  nomenclatura: string;
  descricaoTratamentoTributario: string;
  percentualReducaoCbs: number;
  percentualReducaoIbsUf: number;
  percentualReducaoIbsMun: number;
  dataAtualizacao: string | null;
  tiposDfe: { sigla: string; descricao: string }[];
};

export type SituacaoDoMotor = {
  codigo: string;
  descricao: string;
  /** Códigos (cClassTrib) das classificações da situação. */
  classificacoes: string[];
};

export type FundamentacaoDoMotor = {
  codigoClassificacaoTributaria: string;
  texto: string;
  textoCurto: string;
  referenciaNormativa: string;
};

export type DadosDoMotor = {
  versao: VersaoDoMotor;
  /** Data (AAAA-MM-DD) pela qual as tabelas foram pedidas ao motor. */
  dataReferencia: string;
  classificacoes: ClassificacaoDoMotor[];
  situacoes: SituacaoDoMotor[];
  fundamentacoes: FundamentacaoDoMotor[];
  ncms: { ncm: string; descricao: string }[];
  nbs: { codigo: string; descricao: string }[];
  /** NBS aplicáveis por cClassTrib, só das classificações cuja nomenclatura cita NBS. */
  nbsPorClassificacao: Record<string, string[]>;
};

/** O que o banco guarda: uma linha por classificação, já com CST, documentos e fundamentação. */
export type LinhaDeClassificacao = {
  codigo: string;
  cst: string;
  cstDescricao: string;
  descricao: string;
  tipoAliquota: string;
  nomenclatura: string;
  tratamento: string;
  reducaoCbs: number;
  reducaoIbsUf: number;
  reducaoIbsMun: number;
  /** Siglas dos documentos fiscais em que a classificação vale. */
  documentos: string[];
  atualizadaEm: string | null;
  fundamentacao: { texto: string; textoCurto: string; referencia: string }[];
  /** Vale para qualquer NBS (o motor não restringe por vínculo). */
  todasNbs: boolean;
};

export type TabelasParaGravar = {
  versao: {
    chave: string;
    versaoApp: string;
    versaoDb: string;
    dataVersaoDb: string;
    descricaoVersaoDb: string;
    dataReferencia: string;
  };
  classificacoes: LinhaDeClassificacao[];
  ncms: { ncm: string; descricao: string }[];
  nbs: { nbs: string; descricao: string }[];
  vinculosNbs: { classificacao: string; nbs: string }[];
};
