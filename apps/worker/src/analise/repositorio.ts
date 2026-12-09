import type { Database, Json } from "../../../web/adapters/supabase/tipos-banco.ts";
import type { ClienteDoBanco } from "../base.ts";
import { ErroTemporario } from "../fila.ts";
import type { LeitorDeXml, RepositorioDeAnalise } from "./portas.ts";

type Funcoes = Database["public"]["Functions"];

/**
 * Erro do banco é passageiro: a mensagem volta para a fila. Nada do erro vai para o log. O nome e os
 * argumentos são conferidos pelos tipos gerados do banco.
 */
async function chamar<N extends keyof Funcoes & string>(
  banco: ClienteDoBanco,
  nome: N,
  args: Funcoes[N]["Args"],
): Promise<Funcoes[N]["Returns"]> {
  const { data, error } = await banco.rpc(nome, args);
  if (error) throw new ErroTemporario("banco indisponível", 30);
  return data as Funcoes[N]["Returns"];
}

export function criarRepositorioDeAnalise(banco: ClienteDoBanco): RepositorioDeAnalise {
  return {
    contexto: async (notaId) =>
      (await chamar(banco, "contexto_da_analise", { p_nota: notaId })) as unknown as Awaited<
        ReturnType<RepositorioDeAnalise["contexto"]>
      >,
    async gravar(escritorioId, notaId, analise) {
      const r = (await chamar(banco, "gravar_analise", {
        p_escritorio: escritorioId,
        p_nota: notaId,
        p_analise: analise as Json,
      })) as { criada: boolean } | null;
      return r?.criada ?? false;
    },
    async notasSemAnalise(limite) {
      const linhas = await chamar(banco, "notas_sem_analise", { p_limite: limite });
      return (linhas ?? []).map((l) => ({ notaId: l.nota_id, escritorioId: l.escritorio_id }));
    },
    async recalcularNumeracao(limite) {
      return (await chamar(banco, "recalcular_numeracao", { p_limite: limite })) ?? 0;
    },
    async avaliarClientesSemNota(competencia) {
      return (
        (await chamar(banco, "avaliar_clientes_sem_nota", {
          // O gerador não marca argumento nulo; sem competência, a função usa o mês anterior.
          p_competencia: competencia as string,
        })) ?? 0
      );
    },
  };
}

/** Storage privado pelo cliente com service_role; o XML é dado sensível e nunca vai para log. */
export function criarLeitorDeXml(banco: ClienteDoBanco, balde = "xml"): LeitorDeXml {
  return {
    async ler(caminho) {
      const { data, error } = await banco.storage.from(balde).download(caminho);
      if (error) {
        if (/not.?found|404/i.test(error.message ?? "")) return null;
        throw new ErroTemporario("armazenamento indisponível", 30);
      }
      return data ? await data.text() : null;
    },
  };
}
