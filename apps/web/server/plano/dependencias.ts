import type { DependenciasDoPlano } from "./portas";

let atuais: DependenciasDoPlano | null = null;

/** Em produção monta os adaptadores na primeira chamada; os testes entram por `usarDependenciasDoPlano`. */
export async function dependenciasDoPlano(): Promise<DependenciasDoPlano> {
  if (!atuais) {
    const { montarDependenciasReaisDoPlano } = await import("./dependencias-reais");
    atuais = montarDependenciasReaisDoPlano();
  }
  return atuais;
}

export function usarDependenciasDoPlano(novas: DependenciasDoPlano | null): void {
  atuais = novas;
}
