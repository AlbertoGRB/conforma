import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { exigirVariavel } from "@/server/ambiente";
import type { Database } from "./tipos-banco";

let cliente: SupabaseClient<Database> | null = null;

/**
 * Único lugar onde a service_role existe. Ignora o RLS: só entra aqui o que o servidor
 * precisa fazer em nome do sistema (limite de requisições, cache do CNPJ, logo, e-mail das pessoas).
 */
export function clienteAdmin(): SupabaseClient<Database> {
  cliente ??= createClient<Database>(
    exigirVariavel("SUPABASE_URL"),
    exigirVariavel("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  return cliente;
}
