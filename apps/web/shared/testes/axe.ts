import { axe } from "vitest-axe";

/**
 * Violações de acessibilidade do trecho renderizado. A regra "region" (tudo dentro de um
 * landmark) só vale para a página inteira, então fica desligada para trechos soltos.
 */
export async function violacoesDeAcessibilidade(
  elemento: HTMLElement,
  opcoes: { paginaInteira?: boolean } = {},
) {
  const resultado = await axe(elemento, {
    rules: { region: { enabled: opcoes.paginaInteira ?? false } },
  });
  return resultado.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
}
