import { criarArmazenamentoDeRelatorios } from "@/adapters/supabase/armazenamento-relatorios";
import { criarRepositorioDeRelatorios } from "@/adapters/supabase/repositorio-relatorios";
import { criarFonteDaAnalise } from "./fonte-da-analise";
import type { DependenciasDoRelatorio } from "./portas";

/** Só o servidor de verdade passa por aqui; os testes montam as dependências à mão. */
export function montarDependenciasReaisDoRelatorio(): DependenciasDoRelatorio {
  return {
    fonte: criarFonteDaAnalise(),
    repositorio: criarRepositorioDeRelatorios(),
    armazenamento: criarArmazenamentoDeRelatorios(),
  };
}
