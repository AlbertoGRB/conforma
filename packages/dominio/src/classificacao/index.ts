export {
  interpretarBusca,
  normalizarTexto,
  MAXIMO_DE_CARACTERES_POR_PALAVRA,
  MAXIMO_DE_DIGITOS_DA_BUSCA,
  MAXIMO_DE_PALAVRAS_DA_BUSCA,
  TAMANHO_MINIMO_DA_BUSCA,
} from "./busca.ts";
export type { Busca, MotivoDaRecusaDaBusca, ResultadoDaInterpretacao } from "./busca.ts";
export { chaveDaVersao, montarTabelas } from "./montar.ts";
export type {
  ClassificacaoDoMotor,
  DadosDoMotor,
  FundamentacaoDoMotor,
  LinhaDeClassificacao,
  SituacaoDoMotor,
  TabelasParaGravar,
  VersaoDoMotor,
} from "./tipos.ts";
