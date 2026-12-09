import type { DependenciasDaWhatsapp } from "./portas";

let atuais: DependenciasDaWhatsapp | null = null;

/** Monta o canal da Evolution e os repositórios só na primeira chamada; os testes entram por `usarDependenciasDaWhatsapp`. */
export async function dependenciasDaWhatsapp(): Promise<DependenciasDaWhatsapp> {
  if (!atuais) {
    const { montarDependenciasReaisDaWhatsapp } = await import("./dependencias-reais");
    atuais = montarDependenciasReaisDaWhatsapp();
  }
  return atuais;
}

export function usarDependenciasDaWhatsapp(novas: DependenciasDaWhatsapp | null): void {
  atuais = novas;
}
