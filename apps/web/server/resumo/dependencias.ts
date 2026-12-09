import type { DependenciasDoResumo } from "./portas";

let atuais: DependenciasDoResumo | null = null;

/** Em produção monta os adaptadores de verdade na primeira chamada; os testes entram por `usarDependenciasDoResumo`. */
export async function dependenciasDoResumo(): Promise<DependenciasDoResumo> {
  if (!atuais) {
    const { montarDependenciasReaisDoResumo } = await import("./dependencias-reais");
    atuais = montarDependenciasReaisDoResumo();
  }
  return atuais;
}

export function usarDependenciasDoResumo(novas: DependenciasDoResumo | null): void {
  atuais = novas;
}
