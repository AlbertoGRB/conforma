import { CONFIG_PADRAO_DA_IA as PADRAO, paraConfig } from "@conforma/ia/supabase";
import type { RepositorioIa } from "@/server/ia/portas";
import { conferir } from "./erros-do-banco";
import { clienteDoServidor } from "./servidor";
import type { Database } from "./tipos-banco";

/** Sem linha, vale o padrão da spec: ligada e no tom próximo. */
export function criarRepositorioIa(): RepositorioIa {
  return {
    async config(escritorioId) {
      const banco = await clienteDoServidor();
      const linha = conferir(
        await banco.from("config_ia").select("*").eq("escritorio_id", escritorioId).maybeSingle(),
      );
      return linha ? paraConfig(linha) : PADRAO;
    },

    // Atualiza e, se ainda não há linha, cria. O upsert do PostgREST tentaria alterar a chave,
    // que ninguém tem direito de mudar.
    async salvarConfig(escritorioId, campos) {
      const banco = await clienteDoServidor();
      const mudanca: Database["public"]["Tables"]["config_ia"]["Update"] = {};
      if (campos.ligada !== undefined) mudanca.ligada = campos.ligada;
      if (campos.tom !== undefined) mudanca.tom = campos.tom;
      const atualizadas = conferir(
        await banco
          .from("config_ia")
          .update(mudanca)
          .eq("escritorio_id", escritorioId)
          .select("escritorio_id"),
      );
      if (atualizadas && atualizadas.length > 0) return;
      conferir(
        await banco.from("config_ia").insert({
          escritorio_id: escritorioId,
          ligada: campos.ligada ?? PADRAO.ligada,
          tom: campos.tom ?? PADRAO.tom,
        }),
      );
    },

    async uso(escritorioId) {
      const banco = await clienteDoServidor();
      const linhas = conferir(
        await banco
          .from("uso_ia")
          .select("mes, chamadas, reservas")
          .eq("escritorio_id", escritorioId)
          .order("mes", { ascending: false })
          .limit(24),
      );
      return linhas ?? [];
    },
  };
}
