// Domínio do relatório do cliente (spec 007): puro, sem pdfmake, sem relógio, sem env.
export * from "./tipos.ts";
export { TEXTOS_LEIGOS } from "./textos-leigos.ts";
export {
  competenciaDoInstante,
  decimalPositivo,
  formatarCnpj,
  formatarCompetencia,
  formatarConformidade,
  formatarData,
  formatarDataEHora,
  formatarDinheiro,
  nomeDoMes,
} from "./formatar.ts";
export {
  contrasteComBranco,
  corLegivel,
  nomeDoClienteNoRelatorio,
  recadoComDadoPessoal,
  textoDaCausa,
} from "./regras.ts";
export { montarDados } from "./montar.ts";
export type { CausaLida, FonteLida, OpcoesDoRelatorio, PlacarLido } from "./montar.ts";
export { dadosValidos } from "./validar.ts";
export { compor, iniciaisDoEscritorio } from "./compor.ts";
export type { Composicao } from "./compor.ts";
export { pedidoDoRecado, valoresDoRecado } from "./recado.ts";
