import { interpretarBusca, type Busca } from "@conforma/dominio/classificacao";
import { criarBuscadorPeloBanco } from "@/adapters/supabase/classificacoes";
import { ErroDeRota } from "@/server/erros";
import type { RespostaDaBusca } from "@/shared/contratos/v1-ferramentas";

/** Lê do banco com a chave pública (`anon`), só pela função de busca; os testes trocam por um falso. */
export type BuscadorDeClassificacoes = (busca: Busca) => Promise<RespostaDaBusca>;

let buscador: BuscadorDeClassificacoes | null = null;

export function usarBuscadorDeClassificacoes(novo: BuscadorDeClassificacoes | null): void {
  buscador = novo;
}

/** Interpreta a busca, recusa a curta e consulta as tabelas copiadas. Nada aqui chama o motor. */
export async function buscarClassificacoes(texto: string): Promise<RespostaDaBusca> {
  const interpretada = interpretarBusca(texto);
  if (!interpretada.ok) {
    const curta = interpretada.motivo === "curta";
    throw new ErroDeRota(
      "VALIDACAO",
      curta
        ? "Digite pelo menos 2 caracteres para buscar."
        : "A busca é grande demais. Encurte e tente de novo.",
      [{ campo: "busca", codigo: curta ? "too_small" : "too_big" }],
    );
  }
  buscador ??= criarBuscadorPeloBanco();
  return buscador(interpretada.busca);
}
