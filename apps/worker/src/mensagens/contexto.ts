import type { Mensageiro } from "@conforma/dominio/mensagem";
import type { PortaFila, Registrador } from "../fila.ts";
import type { DependenciasDeMensagens } from "./portas.ts";

/** Tudo o que os consumidores e rotinas do módulo usam, montado uma vez em `montar`. */
export type ContextoDoModulo = {
  d: DependenciasDeMensagens;
  fila: PortaFila;
  mensageiro: Mensageiro;
  agora: () => Date;
  log: Registrador;
};
