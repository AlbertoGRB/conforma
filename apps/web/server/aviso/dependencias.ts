import type { DependenciasDoAviso } from "./portas";

let atuais: DependenciasDoAviso | null = null;

/** Em produção monta o adaptador na primeira chamada; os testes entram por `usarDependenciasDoAviso`. */
export async function dependenciasDoAviso(): Promise<DependenciasDoAviso> {
  if (!atuais) {
    const { montarDependenciasReaisDoAviso } = await import("./dependencias-reais");
    atuais = montarDependenciasReaisDoAviso();
  }
  return atuais;
}

export function usarDependenciasDoAviso(novas: DependenciasDoAviso | null): void {
  atuais = novas;
}
