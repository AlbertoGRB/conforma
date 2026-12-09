import type { DependenciasDaAnalise } from "./portas";

let atuais: DependenciasDaAnalise | null = null;

/** Em produção monta o repositório do Supabase na primeira chamada; os testes entram por `usarDependenciasDaAnalise`. */
export async function dependenciasDaAnalise(): Promise<DependenciasDaAnalise> {
  if (!atuais) {
    const { montarDependenciasReaisDaAnalise } = await import("./dependencias-reais");
    atuais = montarDependenciasReaisDaAnalise();
  }
  return atuais;
}

export function usarDependenciasDaAnalise(novas: DependenciasDaAnalise | null): void {
  atuais = novas;
}
