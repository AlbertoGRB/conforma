import type { SupabaseClient } from "@supabase/supabase-js";
import type { ConfigDoEscritorio, ConsumirLimite, ContaDaIa } from "../portas/index.ts";

const PADRAO: ConfigDoEscritorio = { ligada: true, tom: "proximo" };
const PAGINA = 1000;

/** O cliente aqui é o de service_role; o tipo é solto de propósito, o pacote não conhece o schema. */
type ClienteDoBanco = SupabaseClient;

function conferir<T>(resposta: { data: T | null; error: { message: string } | null }): T | null {
  if (resposta.error) throw new Error("consulta ao banco falhou");
  return resposta.data;
}

export function paraConfig(linha: { ligada: boolean; tom: string }): ConfigDoEscritorio {
  return { ligada: linha.ligada, tom: linha.tom === "formal" ? "formal" : "proximo" };
}

/** Sem linha, vale o padrão da spec 017: ligada e no tom próximo. */
export const CONFIG_PADRAO_DA_IA: ConfigDoEscritorio = PADRAO;

/** Sem sessão de pessoa: a redação roda no servidor e no worker, com a service_role. */
export function criarContaDaIa(banco: ClienteDoBanco): ContaDaIa {
  async function colunas(
    tabela: "cliente" | "contato_cliente" | "membro",
    campos: string[],
    escritorioId: string,
  ): Promise<string[]> {
    const nomes: string[] = [];
    for (let inicio = 0; ; inicio += PAGINA) {
      const linhas = conferir(
        await banco
          .from(tabela)
          .select(campos.join(", "))
          .eq("escritorio_id", escritorioId)
          .range(inicio, inicio + PAGINA - 1),
      ) as unknown as Record<string, string | null>[] | null;
      for (const linha of linhas ?? []) {
        for (const campo of campos) if (linha[campo]) nomes.push(linha[campo]);
      }
      if (!linhas || linhas.length < PAGINA) return nomes;
    }
  }

  return {
    async config(escritorioId) {
      const linha = conferir(
        await banco.from("config_ia").select("*").eq("escritorio_id", escritorioId).maybeSingle(),
      ) as { ligada: boolean; tom: string } | null;
      return linha ? paraConfig(linha) : PADRAO;
    },

    async nomesConhecidos(escritorioId) {
      const escritorio = conferir(
        await banco
          .from("escritorio")
          .select("nome, nome_fantasia")
          .eq("id", escritorioId)
          .maybeSingle(),
      ) as { nome: string | null; nome_fantasia: string | null } | null;
      const proprios = [escritorio?.nome, escritorio?.nome_fantasia].filter((n): n is string =>
        Boolean(n),
      );
      const [clientes, contatos, equipe] = await Promise.all([
        colunas("cliente", ["razao_social", "nome_fantasia"], escritorioId),
        colunas("contato_cliente", ["nome"], escritorioId),
        colunas("membro", ["nome_exibicao"], escritorioId),
      ]);
      return [...new Set([...proprios, ...clientes, ...contatos, ...equipe])];
    },

    async reservarTexto(escritorioId, teto) {
      const { data, error } = await banco.rpc("reservar_texto_ia", {
        escritorio: escritorioId,
        teto,
      });
      if (error || typeof data !== "boolean") throw new Error("reserva de texto de IA falhou");
      return data;
    },

    async registrarUso(escritorioId, uso) {
      const { error } = await banco.rpc("registrar_uso_ia", {
        escritorio: escritorioId,
        novas_chamadas: 0,
        novas_reservas: uso.reservas,
        entrada: uso.tokens.entrada,
        saida: uso.tokens.saida,
      });
      if (error) throw new Error("registro de uso de IA falhou");
    },
  };
}

/** Contador no Postgres (função atômica), então vale entre instâncias do web e do worker. */
export function criarConsumirLimite(banco: ClienteDoBanco): ConsumirLimite {
  return async (chave, maximo, janelaSegundos) => {
    const { data, error } = await banco.rpc("consumir_limite", {
      chave,
      maximo,
      janela_segundos: janelaSegundos,
    });
    const linha = (
      data as { permitido: boolean; restante: number; reinicia_em: string }[] | null
    )?.[0];
    if (error || !linha) throw new Error("contador de limite indisponível");
    return {
      permitido: linha.permitido,
      restante: linha.restante,
      reiniciaEm: new Date(linha.reinicia_em),
    };
  };
}
