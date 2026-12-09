import { criarRepositorioDoAviso } from "@/adapters/supabase/repositorio-aviso";
import type { DependenciasDoAviso } from "./portas";

export function montarDependenciasReaisDoAviso(): DependenciasDoAviso {
  return { repositorio: criarRepositorioDoAviso() };
}
