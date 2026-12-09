export { criarMotorReceita } from "./adaptador.ts";
export {
  criarLeitorDeDadosAbertos,
  type LeitorDeDadosAbertos,
  type ResultadoDaLeitura,
} from "./dados-abertos.ts";
export { lerConfig, type ConfigMotor } from "./config.ts";
export { lerJson, serializarEntrada } from "./json-sem-perda.ts";
export type { Dependencias } from "./transporte.ts";
