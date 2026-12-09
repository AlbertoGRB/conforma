import { createClient } from "@supabase/supabase-js";
import type { BuscadorDeClassificacoes } from "@/server/ferramentas/servico";
import { exigirVariavel } from "@/server/ambiente";
import { respostaDaBuscaEsquema } from "@/shared/contratos/v1-ferramentas";
import type { Database } from "./tipos-banco";

/**
 * Chama `buscar_classificacoes` com a chave pública, sem sessão: é o mesmo caminho que qualquer
 * pessoa de fora teria. As tabelas não dão SELECT a `anon`; só a função devolve linhas.
 */
export function criarBuscadorPeloBanco(): BuscadorDeClassificacoes {
  const cliente = createClient<Database>(
    exigirVariavel("SUPABASE_URL"),
    exigirVariavel("SUPABASE_ANON_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  return async (busca) => {
    const { data, error } = await cliente.rpc(
      "buscar_classificacoes",
      busca.tipo === "numero" ? { digitos: busca.digitos } : { palavras: busca.palavras },
    );
    if (error) throw new Error("busca de classificações indisponível");
    const lida = respostaDaBuscaEsquema.safeParse(data);
    if (!lida.success) throw new Error("resposta da busca fora do contrato");
    return lida.data;
  };
}
