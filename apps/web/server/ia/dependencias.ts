import type { DependenciasDaIa } from "./portas";

let atuais: DependenciasDaIa | null = null;

/** Em produção monta os adaptadores de verdade na primeira chamada; os testes entram por `usarDependenciasDaIa`. */
export async function dependenciasDaIa(): Promise<DependenciasDaIa> {
  if (!atuais) {
    const { montarDependenciasReaisDaIa } = await import("./dependencias-reais");
    atuais = montarDependenciasReaisDaIa();
  }
  return atuais;
}

export function usarDependenciasDaIa(novas: DependenciasDaIa | null): void {
  atuais = novas;
}
