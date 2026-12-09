/**
 * O que todo módulo do worker recebe. Cada módulo (entrada, cobranca, mensagens) monta os próprios
 * adaptadores a partir daqui e devolve consumidores e rotinas; nada mais é compartilhado.
 */
import type { Mensageiro } from "@conforma/dominio/mensagem";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../web/adapters/supabase/tipos-banco.ts";
import type { ConsumidorRegistrado, PortaFila, Registrador, Rotinas } from "./fila.ts";

export type ClienteDoBanco = SupabaseClient<Database>;

export type BaseDoWorker = {
  /** Cliente com service_role: ignora o RLS, então toda consulta filtra por escritório. */
  banco: ClienteDoBanco;
  fila: PortaFila;
  /** Saída única de WhatsApp e e-mail (016). A 003 e a 008 só enfileiram por aqui. */
  mensageiro: Mensageiro;
  log: Registrador;
  agora: () => Date;
};

export type ModuloDoWorker = {
  consumidores: ConsumidorRegistrado[];
  rotinas: Rotinas;
};

export type MontarModulo = (base: BaseDoWorker) => ModuloDoWorker;
