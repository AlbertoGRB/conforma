import { TETO_DE_ITENS_DO_AVISO } from "@/shared/contratos/v1-aviso";

/*
 * Endereços das telas que uma feature abre a partir de outra. Levam só uuid e competência,
 * nunca texto digitado. As pontes de `features/analise` e o detalhe da nota usam estes.
 */

/** Detalhe da nota (spec 006). */
export const enderecoDaNota = (notaId: string): string => `/notas/${notaId}`;

/** "Avisar o cliente" (spec 006). `causaId` pode repetir (até 5); `causaId` e `notaId` são opcionais. */
export function enderecoDoAviso(
  clienteId: string,
  opcoes: { causaIds?: string[]; notaId?: string } = {},
): string {
  const busca = new URLSearchParams();
  for (const id of (opcoes.causaIds ?? []).slice(0, TETO_DE_ITENS_DO_AVISO)) {
    busca.append("causaId", id);
  }
  if (opcoes.notaId) busca.set("notaId", opcoes.notaId);
  const texto = busca.toString();
  return `/clientes/${clienteId}/avisar${texto ? `?${texto}` : ""}`;
}

/** Relatórios (spec 007); com `clienteId`, abre o relatório daquele cliente. */
export function enderecoDosRelatorios(competencia: string, clienteId?: string): string {
  const busca = new URLSearchParams();
  if (clienteId) busca.set("clienteId", clienteId);
  busca.set("competencia", competencia);
  return `/relatorios?${busca}`;
}
