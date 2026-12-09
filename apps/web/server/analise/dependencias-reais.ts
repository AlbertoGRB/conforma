import type { DependenciasDaAnalise } from "./portas";
import { criarRepositorioDaAnalise } from "./repositorio-supabase";

/** Só o servidor de verdade passa por aqui; os testes montam o repositório à mão. */
export function montarDependenciasReaisDaAnalise(): DependenciasDaAnalise {
  return { repositorio: criarRepositorioDaAnalise() };
}
