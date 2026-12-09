import { criarArmazenamentoDeExportacoes } from "@/adapters/supabase/armazenamento-exportacoes";
import { criarRepositorioDeExportacoes } from "@/adapters/supabase/repositorio-exportacoes";
import type { DependenciasDaExportacao } from "./portas";

/** Só o servidor de verdade passa por aqui; os testes montam as dependências à mão. */
export function montarDependenciasReaisDaExportacao(): DependenciasDaExportacao {
  return {
    repositorio: criarRepositorioDeExportacoes(),
    armazenamento: criarArmazenamentoDeExportacoes(),
  };
}
