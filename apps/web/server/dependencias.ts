import type { Dependencias } from "./portas";

let atuais: Dependencias | null = null;

/** Em produção monta os adaptadores de verdade na primeira chamada; os testes entram por `usarDependencias`. */
export async function dependencias(): Promise<Dependencias> {
  if (!atuais) {
    const { montarDependenciasReais } = await import("./dependencias-reais");
    atuais = montarDependenciasReais();
  }
  return atuais;
}

export function usarDependencias(novas: Dependencias | null): void {
  atuais = novas;
}
