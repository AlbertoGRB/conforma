import type { DependenciasDaEntrada } from "./portas";

let atuais: DependenciasDaEntrada | null = null;

/** Em produção monta os adaptadores de verdade na primeira chamada; os testes entram por `usarDependenciasDaEntrada`. */
export async function dependenciasDaEntrada(): Promise<DependenciasDaEntrada> {
  if (!atuais) {
    const { montarDependenciasReaisDaEntrada } = await import("./dependencias-reais");
    atuais = montarDependenciasReaisDaEntrada();
  }
  return atuais;
}

export function usarDependenciasDaEntrada(novas: DependenciasDaEntrada | null): void {
  atuais = novas;
}
