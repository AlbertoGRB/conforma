import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { exigirVariavel } from "@/server/ambiente";
import { opcoesDoCookie } from "./opcoes-do-cookie";
import type { Database } from "./tipos-banco";

export type ClienteDoBanco = SupabaseClient<Database>;

/** Cliente com a sessão da pessoa (cookie), então o RLS vale em toda consulta. */
export async function clienteDoServidor(): Promise<ClienteDoBanco> {
  const jarro = await cookies();
  return createServerClient<Database>(
    exigirVariavel("SUPABASE_URL"),
    exigirVariavel("SUPABASE_ANON_KEY"),
    {
      cookies: {
        getAll: () => jarro.getAll(),
        setAll: (lista) => {
          try {
            for (const { name, value, options } of lista) {
              jarro.set(name, value, { ...options, ...opcoesDoCookie() });
            }
          } catch {
            // chamado de um lugar onde o cookie não pode ser gravado; o proxy renova a sessão
          }
        },
      },
    },
  );
}
