import { criarConsumirLimite } from "@conforma/ia/supabase";
import type { ConsumirLimite } from "@/server/portas";
import { clienteAdmin } from "./admin";

/** Contador no Postgres (função atômica), então vale entre instâncias do web. */
export const consumirLimitePeloBanco: ConsumirLimite = (chave, maximo, janelaSegundos) =>
  criarConsumirLimite(clienteAdmin())(chave, maximo, janelaSegundos);
