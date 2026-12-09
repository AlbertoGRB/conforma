import type { Paginacao } from "@/shared/contratos/v1";

/** O que um handler devolve; `definirRota` transforma isto no envelope. */
export type Resultado =
  | { tipo: "dados"; status: number; dados: unknown }
  | { tipo: "lista"; dados: unknown[]; paginacao: Paginacao }
  | { tipo: "vazio" }
  | { tipo: "redirecionar"; para: string };

export const ok = (dados: unknown): Resultado => ({ tipo: "dados", status: 200, dados });
export const criado = (dados: unknown): Resultado => ({ tipo: "dados", status: 201, dados });
export const aceito = (dados: unknown): Resultado => ({ tipo: "dados", status: 202, dados });
export const semConteudo = (): Resultado => ({ tipo: "vazio" });
export const lista = (dados: unknown[], paginacao: Paginacao): Resultado => ({
  tipo: "lista",
  dados,
  paginacao,
});
export const redirecionar = (para: string): Resultado => ({ tipo: "redirecionar", para });

export function paginar(total: number, pagina: number, porPagina: number): Paginacao {
  const totalDePaginas = Math.max(1, Math.ceil(total / porPagina));
  return { total, pagina, porPagina, totalDePaginas, temMais: pagina < totalDePaginas };
}
