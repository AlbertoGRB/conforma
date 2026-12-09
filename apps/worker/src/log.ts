import { serializarLog } from "@conforma/dominio/log";
import type { Registrador } from "./fila.ts";

/** Uma linha JSON por evento, com a mesma redação do web: nenhum dado pessoal chega ao log. */
export const registrarNoConsole: Registrador = (evento, campos = {}) => {
  console.log(serializarLog({ evento, ...campos, em: new Date().toISOString() }));
};
