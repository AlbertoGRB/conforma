import type { DependenciasDoRelatorio } from "./portas";

let atuais: DependenciasDoRelatorio | null = null;

/** Em produção monta os adaptadores na primeira chamada; os testes entram por `usarDependenciasDoRelatorio`. */
export async function dependenciasDoRelatorio(): Promise<DependenciasDoRelatorio> {
  if (!atuais) {
    const { montarDependenciasReaisDoRelatorio } = await import("./dependencias-reais");
    atuais = montarDependenciasReaisDoRelatorio();
  }
  return atuais;
}

export function usarDependenciasDoRelatorio(novas: DependenciasDoRelatorio | null): void {
  atuais = novas;
}
