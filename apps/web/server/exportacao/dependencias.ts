import type { DependenciasDaExportacao } from "./portas";

let atuais: DependenciasDaExportacao | null = null;

/** Em produção monta os adaptadores na primeira chamada; os testes entram por `usarDependenciasDaExportacao`. */
export async function dependenciasDaExportacao(): Promise<DependenciasDaExportacao> {
  if (!atuais) {
    const { montarDependenciasReaisDaExportacao } = await import("./dependencias-reais");
    atuais = montarDependenciasReaisDaExportacao();
  }
  return atuais;
}

export function usarDependenciasDaExportacao(novas: DependenciasDaExportacao | null): void {
  atuais = novas;
}
